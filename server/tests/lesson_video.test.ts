import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryStore } from "../src/papers.ts";
import { fileStore } from "../src/node_store.ts";
import { LessonVideoService, isHeyGenMediaUrl, type LessonVideoOptions } from "../src/lesson_video.ts";

const options = (extra: Partial<LessonVideoOptions> = {}): LessonVideoOptions => ({
  store: memoryStore(), revision: "adam-v9-en-v1", prompt: "Explain Adam with cited diagrams.",
  sourceUrl: "https://arxiv.org/pdf/1412.6980v9", ...extra,
});
const json = (data: unknown, status = 200) => new Response(JSON.stringify({ data }), { status });
const media = "https://resource2.heygen.ai/videos/adam.mp4";

test("missing API key is explicit; reading and polling never submit", async () => {
  let calls = 0;
  const service = new LessonVideoService(options({ fetcher: async () => { calls++; throw new Error(); } }));
  assert.equal((await service.read()).status, "unavailable");
  assert.equal((await service.poll()).status, "unavailable");
  assert.equal((await service.start()).status, "unavailable");
  assert.equal(calls, 0);
});

test("concurrent starts across service instances and restart reuse one job", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "banyan-video-")), "store.json");
  const store = fileStore(path);
  let posts = 0;
  const fetcher: typeof fetch = async (url, init) => {
    assert.equal(url, "https://api.heygen.com/v3/video-agents");
    assert.equal(init?.method, "POST");
    assert.equal((init?.headers as Record<string, string>)["X-Api-Key"], "secret");
    const body = JSON.parse(init?.body as string);
    assert.equal(body.mode, "generate");
    assert.equal(body.orientation, "landscape");
    assert.equal(body.files[0].url, "https://arxiv.org/pdf/1412.6980v9");
    posts++;
    await new Promise(resolve => setTimeout(resolve, 5));
    return json({ session_id: "session_1", status: "thinking", video_id: null });
  };
  const a = new LessonVideoService(options({ store, apiKey: "secret", fetcher }));
  const b = new LessonVideoService(options({ store, apiKey: "secret", fetcher }));
  const results = await Promise.all([a.start(), b.start(), a.start()]);
  assert(results.every(r => r.sessionId === "session_1"));
  const restarted = new LessonVideoService(options({ store: fileStore(path), apiKey: "secret", fetcher }));
  assert.equal((await restarted.start()).sessionId, "session_1");
  assert.equal(posts, 1);
  assert(!(await store.get(a.key))?.includes("secret"));
});

test("two-stage status polling yields validated playback and preserves version", async () => {
  const calls: string[] = [];
  const service = new LessonVideoService(options({ apiKey: "key", fetcher: async (url) => {
    calls.push(String(url));
    if (calls.length === 1) return json({ session_id: "s1", status: "thinking" });
    if (String(url).endsWith("/video-agents/s1")) return json({ status: "generating", video_id: "v1" });
    return json({ status: "completed", video_url: media, video_page_url: "https://app.heygen.com/videos/v1" });
  } }));
  await service.start();
  const result = await service.poll();
  assert.equal(result.status, "ready");
  assert.equal(result.url, media);
  assert.equal(result.videoId, "v1");
  assert.equal(result.revision, "adam-v9-en-v1");
  assert.equal(calls.length, 3);
  assert.equal((await service.start()).url, media);
  assert.equal(calls.length, 3);
});

test("ambiguous paid submission is never repeated, including after restart", async () => {
  const store = memoryStore();
  let calls = 0;
  const fetcher: typeof fetch = async () => { calls++; throw new Error("secret provider diagnostics"); };
  const a = new LessonVideoService(options({ store, apiKey: "secret", fetcher }));
  const result = await a.start();
  assert.equal(result.status, "unknown");
  assert(!JSON.stringify(result).includes("secret"));
  const b = new LessonVideoService(options({ store, apiKey: "secret", fetcher }));
  await b.start(); await b.poll();
  assert.equal(calls, 1);
});

test("bounded timeout also handles a provider that ignores AbortSignal", async () => {
  const service = new LessonVideoService(options({ apiKey: "key", timeoutMs: 10, fetcher: () => new Promise(() => {}) }));
  assert.equal((await service.start()).status, "unknown");
});

test("provider rejection and failed render do not trigger automatic retries", async () => {
  let calls = 0;
  const service = new LessonVideoService(options({ apiKey: "key", fetcher: async () => { calls++; return json({ message: "private" }, 401); } }));
  assert.equal((await service.start()).status, "failed");
  await service.start(); await service.poll();
  assert.equal(calls, 1);
  assert(!(await service.read()).message.includes("private"));
  const failed = new LessonVideoService(options({ apiKey: "key", fetcher: async () => json({ status: "failed", failure_message: "private" }) }));
  await failed.adopt({ videoId: "v1" });
  assert.equal((await failed.poll()).status, "failed");
});

test("polling outages retain job IDs and recover without another submission", async () => {
  let calls = 0;
  let now = 1000;
  const service = new LessonVideoService(options({ apiKey: "key", now: () => now, fetcher: async () => ++calls === 1
    ? json({}, 503) : json({ status: "completed", video_url: media }) }));
  await service.adopt({ videoId: "existing" });
  assert.equal((await service.poll()).status, "unknown");
  assert.equal((await service.start()).videoId, "existing");
  now += 10001;
  assert.equal((await service.poll()).status, "ready");
  assert.equal(calls, 2);
});

test("concurrent panels share one lookup, respect freshness, and refresh ready URLs after cooldown", async () => {
  const store = memoryStore();
  let now = 1000, calls = 0;
  const fetcher: typeof fetch = async (url) => {
    calls++;
    await new Promise(resolve => setTimeout(resolve, 5));
    if (String(url).includes("video-agents")) return json({ status: "generating", video_id: "v1" });
    return json({ status: "completed", video_url: `${media}?version=${calls}` });
  };
  const opts = options({ store, apiKey: "key", now: () => now, fetcher });
  const a = new LessonVideoService(opts), b = new LessonVideoService(opts);
  await a.adopt({ sessionId: "s1" });
  const results = await Promise.all([a.poll(), b.poll(), a.poll(), b.poll()]);
  assert(results.every(r => r.status === "ready" && r.url === `${media}?version=2`));
  assert.equal(calls, 2); // one session GET + one render GET, not one pair per panel
  results[0].url = "mutated by caller";
  assert.equal((await b.poll()).url, `${media}?version=2`);
  assert.equal(calls, 2);
  now += 10000;
  assert.equal((await b.poll()).url, `${media}?version=3`);
  assert.equal(calls, 3); // known video ID skips the session on subsequent polls
  await a.adopt({ videoId: "replacement", url: `${media}?adopted=1` });
  await b.poll();
  assert.equal(calls, 4); // adoption invalidates the earlier fresh result
});

test("plugin-produced video can be attached without an API key; unsafe URLs are rejected", async () => {
  const service = new LessonVideoService(options());
  assert.equal((await service.adopt({ videoId: "plugin-video", url: media })).status, "ready");
  assert.equal((await service.poll()).url, media);
  for (const url of ["javascript:alert(1)", "http://resource2.heygen.ai/video.mp4", "https://resource2.heygen.ai.evil.test/x", "https://secret@resource2.heygen.ai/x", "https://resource2.heygen.ai:8443/x", "https://localhost/x"]) {
    assert.equal(isHeyGenMediaUrl(url), false);
    await assert.rejects(service.adopt({ url }));
  }
  await assert.rejects(service.adopt({ videoId: "../secret" }));
  await assert.rejects(service.adopt({ url: media, pageUrl: "https://evil.test" }));
});

test("untrusted provider playback URLs and corrupt cache cannot start another paid job", async () => {
  const store = memoryStore();
  let calls = 0;
  const service = new LessonVideoService(options({ store, apiKey: "key", fetcher: async () => { calls++; return json({ status: "completed", video_url: "https://evil.test/track.mp4" }); } }));
  await service.adopt({ videoId: "video" });
  assert.equal((await service.poll()).status, "unknown");
  assert.equal((await service.read()).url, undefined);
  await store.put(service.key, "not json");
  assert.equal((await service.start()).status, "unknown");
  assert.equal(calls, 1);
});

test("lesson source and revision are constrained before requests", () => {
  for (const sourceUrl of ["https://arxiv.org/pdf/1412.6980", "https://localhost/paper.pdf", "https://arxiv.org/pdf/1412.6980v9?redirect=evil", "file:///tmp/paper.pdf"]) {
    assert.throws(() => new LessonVideoService(options({ sourceUrl })));
  }
  assert.throws(() => new LessonVideoService(options({ revision: "../other" })));
  assert.throws(() => new LessonVideoService(options({ prompt: "x".repeat(10001) })));
});

test("interrupted submission and unavailable storage cannot create another paid job", async () => {
  const store = memoryStore();
  let calls = 0;
  const service = new LessonVideoService(options({ store, apiKey: "key", fetcher: async () => { calls++; return json({ session_id: "s" }); } }));
  await store.put(service.key, JSON.stringify({ schemaVersion: 1, revision: "adam-v9-en-v1", status: "queued", message: "Submitting", updatedAt: new Date().toISOString() }));
  assert.equal((await service.start()).status, "queued");
  assert.equal((await service.poll()).status, "unknown");
  assert.equal(calls, 0);
  const broken = new LessonVideoService(options({ apiKey: "key", store: { get: async () => null, put: async () => { throw new Error("storage path private"); } }, fetcher: async () => { calls++; return json({ session_id: "s" }); } }));
  await assert.rejects(broken.start(), /video state could not be saved/);
  assert.equal(calls, 0);
  const unreadable = new LessonVideoService(options({ apiKey: "key", store: { get: async () => { throw new Error("private"); }, put: async () => {} }, fetcher: async () => { calls++; return json({ session_id: "s" }); } }));
  assert.equal((await unreadable.start()).status, "unknown");
  assert.equal(calls, 0);
});
