import type { LessonVideo } from "../../shared/types.ts";
import type { Store } from "./papers.ts";

const API = "https://api.heygen.com";
const MEDIA_HOSTS = new Set(["resource.heygen.ai", "resource2.heygen.ai", "resource3.heygen.ai", "files.heygen.ai", "cdn.heygen.ai", "assets.heygen.ai"]);
const ID = /^[a-zA-Z0-9_-]{1,160}$/;
const validId = (value: unknown): value is string => typeof value === "string" && ID.test(value);
const STATES = new Set(["unavailable", "idle", "queued", "processing", "ready", "failed", "unknown"]);
// KV is not an atomic lock. This protects a single Node process sharing one Store.
// Worker callers must not expose start(); publish/adopt a pre-generated lesson instead.
const locks = new WeakMap<Store, Map<string, Promise<unknown>>>();
type PollEntry = { pending?: Promise<LessonVideo>; value?: LessonVideo; expiresAt: number };
const polls = new WeakMap<Store, Map<string, PollEntry>>();
const POLL_FRESHNESS_MS = 10000;

export function isHeyGenMediaUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && MEDIA_HOSTS.has(u.hostname);
  } catch { return false; }
}
export function isHeyGenPageUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname === "app.heygen.com" && !u.username && !u.password && !u.port;
  } catch { return false; }
}

export interface LessonVideoOptions {
  store: Store; revision: string; prompt: string; sourceUrl: string;
  apiKey?: string; fetcher?: typeof fetch; timeoutMs?: number; now?: () => number;
}
type Saved = LessonVideo & { schemaVersion: 1; updatedAt: string };
class ProviderError extends Error {
  definite: boolean;
  constructor(message: string, definite = false) { super(message); this.definite = definite; }
}

/** Versioned, resumable HeyGen job. Read/poll never submit a paid job. */
export class LessonVideoService {
  private opts: LessonVideoOptions;
  readonly key: string;
  constructor(opts: LessonVideoOptions) {
    if (!ID.test(opts.revision)) throw new Error("Invalid lesson revision.");
    const source = new URL(opts.sourceUrl);
    if (source.protocol !== "https:" || source.hostname !== "arxiv.org" || !/^\/pdf\/\d{4}\.\d{4,5}v\d+$/.test(source.pathname) || source.search || source.hash || source.username || source.password || source.port) {
      throw new Error("Use a versioned arXiv PDF as the lesson source.");
    }
    if (!opts.prompt.trim() || opts.prompt.length > 10000) throw new Error("Video script must contain 1–10,000 characters.");
    this.opts = opts;
    this.key = `lesson-video:v1:${opts.revision}`;
  }

  private state(status: LessonVideo["status"], message: string, previous?: Partial<LessonVideo>): LessonVideo {
    return { ...previous, status, message, revision: this.opts.revision };
  }
  private async cached(): Promise<LessonVideo | null> {
    let raw: string | null;
    try { raw = await this.opts.store.get(this.key); }
    catch { return this.state("unknown", "The video record is temporarily unavailable. Check again later; no new generation was submitted."); }
    if (raw === null) return null;
    try {
      const v = JSON.parse(raw) as Saved;
      if (v.schemaVersion !== 1 || v.revision !== this.opts.revision || !STATES.has(v.status) || typeof v.message !== "string" ||
        (v.videoId !== undefined && !validId(v.videoId)) || (v.sessionId !== undefined && !validId(v.sessionId)) ||
        (v.url !== undefined && !isHeyGenMediaUrl(v.url)) || (v.pageUrl !== undefined && !isHeyGenPageUrl(v.pageUrl)) ||
        (v.status === "ready" && !v.url)) throw new Error();
      const { status, message, revision, url, pageUrl, videoId, sessionId } = v;
      return { status, message, revision, ...(url ? { url } : {}), ...(pageUrl ? { pageUrl } : {}), ...(videoId ? { videoId } : {}), ...(sessionId ? { sessionId } : {}) };
    } catch { return this.state("unknown", "The video record needs review. Contact the service maintainer; no new generation was submitted."); }
  }
  private async save(value: LessonVideo): Promise<LessonVideo> {
    try { await this.opts.store.put(this.key, JSON.stringify({ ...value, schemaVersion: 1, updatedAt: new Date().toISOString() } satisfies Saved)); }
    catch { throw new Error("The video state could not be saved. Check storage before submitting again."); }
    // An operator adoption or a newly submitted job supersedes an old poll result.
    const poll = polls.get(this.opts.store)?.get(this.key);
    if (poll) { poll.value = undefined; poll.expiresAt = 0; }
    return value;
  }
  private async serial<T>(operation: () => Promise<T>): Promise<T> {
    let map = locks.get(this.opts.store);
    if (!map) { map = new Map(); locks.set(this.opts.store, map); }
    const previous = map.get(this.key) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    map.set(this.key, current);
    try { return await current; }
    finally { if (map.get(this.key) === current) map.delete(this.key); }
  }
  private async api(path: string, body?: object): Promise<Record<string, unknown>> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new ProviderError("The HeyGen request timed out. Check the video status again shortly.")); }, this.opts.timeoutMs ?? 20000);
    });
    const request = async () => {
      let response: Response;
      try {
        response = await (this.opts.fetcher ?? fetch)(API + path, {
          method: body ? "POST" : "GET", signal: controller.signal, redirect: "error",
          headers: { "X-Api-Key": this.opts.apiKey!, ...(body ? { "Content-Type": "application/json" } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
      } catch { throw new ProviderError("The HeyGen request outcome is uncertain. Check the video status again shortly."); }
      if (!response.ok) {
        const message = response.status === 401 || response.status === 403 ? "HeyGen authorization is unavailable. Check the server configuration."
          : response.status === 429 ? "HeyGen is busy or the account has reached a limit. Check the account before continuing."
          : "The HeyGen request failed. Open the task in HeyGen to check its status.";
        throw new ProviderError(message, response.status >= 400 && response.status < 500 && response.status !== 408);
      }
      let value: any;
      try { value = await response.json(); } catch { throw new ProviderError("HeyGen returned an unrecognized task status."); }
      if (!value?.data || typeof value.data !== "object" || Array.isArray(value.data)) throw new ProviderError("HeyGen returned an unrecognized task status.");
      return value.data as Record<string, unknown>;
    };
    try { return await Promise.race([request(), timeout]); }
    finally { clearTimeout(timer); }
  }

  async read(): Promise<LessonVideo> {
    return await this.cached() ?? (this.opts.apiKey
      ? this.state("idle", "The video has not been generated yet.")
      : this.state("unavailable", "The video is not ready because HeyGen is not configured on this server. The source-linked reading is available below."));
  }

  /** Caller must authorize paid generation; never expose this on shared non-atomic KV. */
  async start(): Promise<LessonVideo> {
    return this.serial(async () => {
      const existing = await this.cached();
      if (existing) return existing;
      if (!this.opts.apiKey) return this.read();
      // Save before POST: a crash or ambiguous timeout must not trigger another paid job.
      await this.save(this.state("queued", "Submitting the video task. Please do not submit another generation."));
      let next: LessonVideo;
      try {
        const data = await this.api("/v3/video-agents", {
          prompt: this.opts.prompt, mode: "generate", orientation: "landscape", incognito_mode: true,
          files: [{ type: "url", url: this.opts.sourceUrl }],
        });
        const sessionId = typeof data.session_id === "string" && ID.test(data.session_id) ? data.session_id : undefined;
        const videoId = typeof data.video_id === "string" && ID.test(data.video_id) ? data.video_id : undefined;
        if (!sessionId && !videoId) throw new ProviderError("The task may have been submitted, but no task ID was received. Check HeyGen before submitting again.");
        const ref = { ...(sessionId ? { sessionId, pageUrl: `https://app.heygen.com/video-agent/${sessionId}` } : {}), ...(videoId ? { videoId } : {}) };
        next = data.status === "failed" || data.status === "cancelled"
          ? this.state("failed", "HeyGen did not complete this video. Open the task to review it.", ref)
          : data.status === "waiting_for_input"
            ? this.state("unknown", "HeyGen needs more information. Open the task to respond.", ref)
            : this.state("processing", "HeyGen is generating the video. It will appear here when ready.", ref);
      } catch (error) {
        next = this.state(error instanceof ProviderError && error.definite ? "failed" : "unknown",
          error instanceof ProviderError ? error.message : "The submission outcome is uncertain. Check HeyGen before submitting again.");
      }
      return this.save(next);
    });
  }

  async poll(): Promise<LessonVideo> {
    // Plugin-only records have no provider requests to coalesce and must reflect adoption immediately.
    if (!this.opts.apiKey) return this.pollOnce();
    let map = polls.get(this.opts.store);
    if (!map) { map = new Map(); polls.set(this.opts.store, map); }
    let entry = map.get(this.key);
    if (!entry) { entry = { expiresAt: 0 }; map.set(this.key, entry); }
    if (entry.pending) return { ...await entry.pending };
    const now = this.opts.now ?? Date.now;
    if (entry.value && entry.expiresAt > now()) return { ...entry.value };
    const shared = entry;
    // Share the complete session -> render lookup across server instances/panels.
    // Cooldown starts after completion, so slow provider calls cannot create a backlog.
    const operation = this.pollOnce().then(value => {
      shared.value = { ...value };
      shared.expiresAt = now() + POLL_FRESHNESS_MS;
      return value;
    }).finally(() => { if (shared.pending === operation) shared.pending = undefined; });
    shared.pending = operation;
    return { ...await operation };
  }

  private async pollOnce(): Promise<LessonVideo> {
    return this.serial(async () => {
      const previous = await this.cached();
      if (!previous) return this.read();
      if (previous.status === "failed" || previous.status === "unavailable" || previous.status === "idle") return previous;
      if (!previous.sessionId && !previous.videoId) {
        if (previous.status === "ready") return previous; // trusted pre-generated URL
        return this.save(this.state("unknown", "No task ID is available. Check HeyGen before submitting again.", previous));
      }
      if (!this.opts.apiKey) return previous; // OAuth/plugin videos can be attached without an API key.
      let next = previous;
      try {
        if (!next.videoId) {
          const session = await this.api(`/v3/video-agents/${next.sessionId}`);
          if (session.status === "failed" || session.status === "cancelled") return this.save(this.state("failed", "HeyGen did not complete this video. Open the task to review it.", next));
          if (session.status === "waiting_for_input") return this.save(this.state("unknown", "HeyGen needs more information. Open the task to respond.", next));
          if (typeof session.video_id === "string" && ID.test(session.video_id)) next = { ...next, videoId: session.video_id };
          else return this.save(this.state("processing", "HeyGen is preparing the narration and diagrams. Please wait.", next));
        }
        const video = await this.api(`/v3/videos/${next.videoId}`);
        if (video.status === "failed" || video.status === "cancelled") next = this.state("failed", "HeyGen could not generate the video. Open the task to review it; no automatic retry was submitted.", next);
        else if (video.status === "completed") {
          if (typeof video.video_url !== "string" || !isHeyGenMediaUrl(video.video_url)) throw new ProviderError("The video is complete, but its playback URL could not be validated. Open HeyGen to review it.");
          next = this.state("ready", "The video is ready.", { ...next, url: video.video_url,
            ...(typeof video.video_page_url === "string" && isHeyGenPageUrl(video.video_page_url) ? { pageUrl: video.video_page_url } : {}) });
        } else next = this.state("processing", "HeyGen is rendering the video. Please wait.", next);
      } catch (error) {
        // A failed GET cannot justify submitting a new job. Retain IDs for recovery.
        next = this.state(previous.status === "ready" ? "ready" : "unknown",
          error instanceof ProviderError ? error.message : "The video status is temporarily unavailable. Check again shortly.", next);
      }
      return this.save(next);
    });
  }

  /** Trusted operator import of a video produced using the HeyGen plugin. No provider call. */
  async adopt(input: { videoId?: string; sessionId?: string; url?: string; pageUrl?: string }): Promise<LessonVideo> {
    if ((!input.videoId && !input.sessionId && !input.url) ||
      (input.videoId !== undefined && !validId(input.videoId)) || (input.sessionId !== undefined && !validId(input.sessionId)) ||
      (input.url !== undefined && !isHeyGenMediaUrl(input.url)) || (input.pageUrl !== undefined && !isHeyGenPageUrl(input.pageUrl))) {
      throw new Error("Only verified HeyGen video IDs and HTTPS playback addresses can be attached.");
    }
    return this.serial(() => this.save(this.state(input.url ? "ready" : "processing",
      input.url ? "The video is ready." : "The video task is linked and awaiting completion.", input)));
  }
}
