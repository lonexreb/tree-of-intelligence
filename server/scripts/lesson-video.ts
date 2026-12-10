#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { fileStore } from "../src/node_store.ts";
import { LessonVideoService } from "../src/lesson_video.ts";
import type { LessonVideo } from "../../shared/types.ts";

const usage = `Usage: node server/scripts/lesson-video.ts <read|start|poll|adopt file.json>

  read   Read the cached Adam video state; never contacts HeyGen.
  start  Submit one paid generation if no record exists; never retries a prior job.
  poll   Refresh an existing job; never creates a new video.
  adopt  Attach trusted HeyGen plugin output from an explicit JSON file.

Environment: BANYAN_STORE selects the local JSON store; HEYGEN_API_KEY enables
API submission/polling. Never put an API key in the adoption JSON or command line.
Output intentionally omits signed playback URLs. Run against the same store used
by your local server, with that server stopped while this command writes state.`;

async function main() {
  const [command, path, ...extra] = process.argv.slice(2);
  if (command === "--help" || command === "-h") { console.log(usage); return; }
  if (!command || !["read", "start", "poll", "adopt"].includes(command) || extra.length ||
    (command === "adopt" ? !path : path !== undefined)) {
    console.error(usage); process.exitCode = 2; return;
  }
  const { ADAM_REVISION, ADAM_SOURCE_URL, ADAM_VIDEO_PROMPT } = await import("../src/adam_lesson.ts");
  const service = new LessonVideoService({
    store: fileStore(), revision: ADAM_REVISION, sourceUrl: ADAM_SOURCE_URL,
    prompt: ADAM_VIDEO_PROMPT, apiKey: process.env.HEYGEN_API_KEY,
  });
  let video: LessonVideo;
  if (command === "adopt") {
    const stat = await import("node:fs/promises").then(fs => fs.stat(path!));
    if (stat.size > 16384) throw new Error("Adoption JSON must be smaller than 16 KiB.");
    const input: unknown = JSON.parse(await readFile(path!, "utf8"));
    const allowed = new Set(["videoId", "sessionId", "url", "pageUrl"]);
    if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.entries(input).some(([k, v]) => !allowed.has(k) || typeof v !== "string")) {
      throw new Error("Adoption JSON may contain only string videoId, sessionId, url and pageUrl fields.");
    }
    video = await service.adopt(input);
  } else video = await service[command as "read" | "start" | "poll"]();
  console.log(JSON.stringify({
    status: video.status, revision: video.revision, message: video.message,
    ...(video.sessionId ? { sessionId: video.sessionId } : {}),
    ...(video.videoId ? { videoId: video.videoId } : {}),
    hasPlaybackUrl: !!video.url, hasHeyGenPage: !!video.pageUrl,
  }, null, 2));
  if (["failed", "unknown", "unavailable"].includes(video.status)) process.exitCode = 1;
}

main().catch(() => {
  // Files, provider responses and environment may contain private data. Keep failures concise.
  console.error("Could not manage the Adam video. Check the command, adoption JSON and local store permissions; no automatic resubmission was attempted.");
  process.exitCode = 1;
});
