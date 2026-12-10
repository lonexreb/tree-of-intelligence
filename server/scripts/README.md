# Adam video operator commands

Run from the repository root with Node 24+. `lesson-video.ts` uses the exact Adam revision and script exported by `server/src/adam_lesson.ts`. These are local maintenance commands, not public MCP tools. They never publish a video or deploy the application.

Use the **same `BANYAN_STORE` path** as the Node server. Stop that server before running a writing command (`start`, `poll` or `adopt`), then restart it: the file store keeps an in-memory snapshot and does not coordinate multiple processes. Start deduplication protects one process; it is not a distributed lock. Do not use this workflow to enable paid starts against Worker KV.

```sh
export BANYAN_STORE=/tmp/banyan-adam-study.json
node server/scripts/lesson-video.ts read
```

For API generation, configure `HEYGEN_API_KEY` privately in the process environment. The key is never printed, stored in the lesson record, or passed in a command argument.

```sh
node server/scripts/lesson-video.ts start
node server/scripts/lesson-video.ts poll
```

`start` submits at most one request for a previously unseen revision. It returns promptly with the job state. `poll` checks the existing session and then the render; run it again after 10–30 seconds while generation is in progress. Neither `read` nor `poll` can create another paid job. An existing failed or uncertain submission is not automatically retried. Check the original task in HeyGen and attach its verified IDs instead of deleting its record and submitting again.

## Attach the sample made through the HeyGen plugin

Once the plugin reports a real completed video, write its returned metadata to a private JSON file. Use `videoId` for the provider's video ID, `sessionId` for the optional Video Agent session, `url` for the direct HTTPS playback URL, and `pageUrl` for the HeyGen application page. Omit unavailable fields. Do not fabricate a URL or label a pending video as complete.

```sh
node server/scripts/lesson-video.ts adopt /private/tmp/adam-heygen-result.json
node server/scripts/lesson-video.ts read
```

`adopt` needs no API key. It accepts only validated IDs and known HeyGen HTTPS hosts. A direct playback URL makes the local record ready; IDs alone leave it processing. Adopting a result replaces the record for this exact revision, so only use it for the matching reviewed Adam script. The output reports whether playback is available but deliberately omits signed URLs.

Plugin OAuth credentials are not available to the repository's Node server. If you attach only a pending ID without an API key, check completion through the plugin and adopt the completed result later. Once a provider playback URL expires, use API `poll` with the video ID to obtain a fresh one, or fetch fresh metadata through the plugin and adopt it again. A cached URL alone does not guarantee permanent playback; retain the HeyGen page link as the user's fallback.

Exit code `0` means a readable idle, queued, processing or ready state; `1` means unavailable, failed, unknown or a command failure; `2` means invalid arguments. These codes do not replace the returned `status`. No secret or signed playback URL is printed.
