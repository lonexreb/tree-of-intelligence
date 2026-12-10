# MCP template contract v1

This contract covers the implemented host shell and its integration with the teammate's research views. Start with [Developer handoff](developer-handoff.md) for branch, setup and ChatGPT connection steps. Tommy owns plugin packaging, the MCP entrypoint, the host bridge and the workspace container. The teammate owns the ASCII engine, all five research views, ingestion (including 4,876 distinct articles), and research backend features. The explicit `open_demo_view` tool serves bundled fixtures in both development and production mode, labeled as samples in model-readable text and the panel. Main through `10777e6` adds separate real research/profile handlers and a Worker OAuth entry; their deployment and live acceptance are not established by demo verification.

## Stable host interface

| Surface | Contract |
| --- | --- |
| `open_research_panel` | Strict empty input `{}`; returns a `trace` payload from the saved Attention graph; opens the conversation panel |
| `get_workspace` | Strict empty input `{}`; returns the same trace; used when refreshing the starter state |
| `open_demo_view` | Strict `{view: "trace" \| "cards" \| "roadmap" \| "path" \| "tree"}`; returns the matching sample `WidgetPayload` plus `demo` metadata |
| Canonical resource | `ui://tree-of-intelligence/research-panel` (`PANEL_URI`); retained for the thread entrypoint and compatibility |
| Demo resource alias | `${PANEL_URI}/demo-<hash>`; `<hash>` is the first 12 hexadecimal characters of SHA-256 over the built `WIDGET_HTML` |
| Trace resource alias | `${PANEL_URI}/trace-<hash>`; used by `trace_lineage` |
| MIME | `text/html;profile=mcp-app` |
| Render tool metadata | `open_research_panel._meta.ui.resourceUri` stays `PANEL_URI`; `open_demo_view._meta.ui.resourceUri` uses the versioned demo alias. The thread entrypoint retains `_meta["openai/ui"].entrypoints = [{"type":"thread"}]` |
| Resource metadata | The canonical URI and both aliases return identical HTML, CSP and available/preferred `fullscreen` display metadata |
| Transport | stdio for local desktop plugins; stateless Streamable HTTP POST `/mcp` for remote hosts |

`thread` requests a conversation entrypoint; the host chooses its actual placement. `fullscreen` is the Extensions display mode used for that entrypoint, not a promise to open a separate browser window. No global/sidebar entrypoint is registered.

ChatGPT uses the resource URI as an HTML cache key. The demo and trace aliases
change when a build changes `WIDGET_HTML`. Rebuild and restart the server, select
**Refresh tools** on the existing ChatGPT connection, then call `trace_lineage`
in a new chat. See the [host cache runbook](chatgpt-verification.md#ui-cache-and-resource-versions).

The three shell/demo tools are read-only, reject extra arguments, and use no
network. The starter response is `structuredContent: {view: "trace", lineage}`,
using the saved Attention citation graph. The frontend still accepts the legacy
empty payload for older hosts. `shared/types.ts` defines the payload unions.

## Demo-view contract

`open_demo_view` has one required enum argument and no paper or freeform-prompt argument. For example:

```json
{"name":"open_demo_view","arguments":{"view":"cards"}}
```

The result's `structuredContent` has the same view-specific fields as a research payload, plus this marker:

```json
{"demo":{"source":"bundled-fixture","label":"Demo · sample data, not live research"}}
```

This is an additional field on the payload, not a replacement envelope. `trace` uses `lineage`, `cards` uses `lesson`, `roadmap` uses `roadmap`, `path` uses `path`, and `tree` opens the paper search/list shell. The animated ASCII tree is `trace`. The server reuses the teammate's committed fixtures; it does not synthesize analysis of a requested paper or claim the path is the current user's progress.

The model selects this tool for explicit fixed-sample requests. The tool uses the shared UI through the demo alias. A validated demo result updates the panel's refresh target so Refresh repeats that view. Starter Refresh calls `get_workspace({})`; a named trace refreshes its current paper and depth.

Demo actions do not stand in for `trace_lineage`, `get_micro_lesson`, `search_papers`, or `save_to_path`. Those real handlers now exist separately. Backend-dependent controls remain disabled for demo payloads even when the real handlers are registered; card navigation and answer reveal remain usable. Real research payloads keep their normal interactions. Do not present a fixture as a successful save, search, authenticated history, or live provider response.

## Implemented research source

`server/src/app.ts` registers the following nine additional tools from main through `10777e6`, alongside three shell/demo tools and the lesson renderer, for **13 total tools**. Its actual Zod schemas are authoritative; use them when adding callers.

| Tool | Result | Access/configuration |
| --- | --- | --- |
| `search_papers` | `{papers}`; snapshot/OpenAlex lookup | Signed-out access supported |
| `trace_lineage` | `{view: "trace", lineage, levels?}` | Signed-out access supported; optional learner context |
| `get_micro_lesson` | Text brief for the host model | Signed-out access supported |
| `show_lesson` | `{view: "cards", lesson}` from validated host-written cards | Signed-out access supported |
| `save_to_path` | `{path}`; `attemptId` is required | Authenticated learner; writes path/check state |
| `get_study_path` | `{view: "path", path}` | Authenticated learner |
| `log_interaction` | `{ok: true}` | App-only, authenticated learner; writes usage state |
| `get_profile` | `{id}` | Authenticated learner |
| `whats_new` | `{papers}` containing recent arXiv entries; optional `branches` (up to four) and `days` (1–14, default 7) | Signed-out access supported; no arXiv key; one-hour cache |
| `build_roadmap` | `{view: "roadmap", roadmap}`; `goal` (2–120 chars), optional `branches` (up to six), optional `learnerContext` | Signed-out access supported; selects from the bundled snapshot |

The Node entry uses `fileStore` at `~/.banyan-tree/store.json`, overridden by `BANYAN_STORE`. Stdio defaults to learner `local`; HTTP remains signed out unless `BANYAN_LOCAL_USER` is set. The lower-level `createServer()` fallback remains in memory. Public demo tunnels use a fresh dedicated store file as well as unset provider keys and learner override; signed-out HTTP must not read a developer's existing cache. `server/src/worker.ts` separately supplies OAuth 2.1/GitHub and `OAUTH_KV`. Actual KV, OAuth client/callback, secrets and deployment require setup and live verification. `open_banyan` remains absent; `build_roadmap` is implemented.

## Teammate integration points

1. Continue building your views in `web/src/ResearchContent.tsx` / `web/src/views.tsx`. `Content.tsx` routes the empty and research states. The teammate's `BanyanAscii` is used for trace results.
2. Register additional tools in `server/src/app.ts`. Keep the model-readable text and protocol expectations in sync with any starter-state changes.
3. Use `await bridge.app.callServerTool({ name: "your_registered_tool", arguments: { /* your schema */ } })` from the UI. For render tools, prefer `bridge.call(name, arguments)`: it routes valid `view` results through the same shell and returns structured data. Data-only tools return their data without changing the view. Raw `app.callServerTool` results do not automatically reroute.
4. Keep credentials and ingestion on the server. The built app is one self-contained HTML resource with no external fetches, fonts or scripts. The development host alone connects to HTTP.
5. Run `npm run build`, then `npm test`. Restart/reinstall the local plugin after rebuilding so its cached server and HTML are refreshed.

The renderer and views from main are reused; do not duplicate them in the plugin lane. New read/write research tools, authentication, storage and data sizes are decisions for the teammate's work, not defined by the shell payload.

## Failure behavior

The shell displays connection errors, rejects malformed/unsupported envelopes, and retains the last successful content if Refresh fails. Trace requests can be retried and use a 30-second timeout. Other panel requests use a 10-second timeout. A disconnected host disables Refresh. Rendering the HTML as a standalone page reports that an MCP host is required.

## Verification boundaries

The final `10777e6` integration passed build/typechecks/skill-map checks, **12 server tests** and **24 browser tests**. Protocol tests isolate `BANYAN_STORE` for stdio and HTTP. Coverage includes research logic, all five demos, Refresh/retry, overlapping requests, telemetry during rendering, both local-response completion orders and disabled demo controls. Worker `wrangler deploy --dry-run` passed without deployment. A remote SDK recheck found all 12 tools, called all five fixed demos successfully, confirmed signed-out `get_profile`, and matched the demo HTML hash to the UI already observed in ChatGPT. This was a protocol recheck, not a new visual or live-provider test.

On 2026-12-10, direct inspection of ChatGPT Work web in Chrome confirmed the actual `oaiusercontent.com` panel for the empty entrypoint, all five natural-language demo requests and explicit skill invocation. After the backend/UI merge, a fresh chat loaded the new six-card UI with diagrams; answer/send/save/quiz controls were disabled, answer reveal worked, and Refresh preserved Cards/Connected. A Chinese request also opened the updated ASCII trace with sample levels/focus/due markers. The Node process had provider keys and its local learner override unset. See [host verification](chatgpt-verification.md) for exact prompts and observations. Separate manual thread-menu launch, native desktop rendering, GitHub OAuth, provider calls and live research workflows remain unverified.

Sources: [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), [OpenAI Extensions](https://developers.openai.com/plugins/build/extensions), [Plugin packaging](https://developers.openai.com/plugins/build/plugins).

## Current integration boundary

The five sample views are reachable with `open_demo_view`. Nine real research/profile handlers are implemented as listed above; only `open_banyan` remains pending among the planned view-opening tools. The development host can also replay `?fixture=trace|cards|roadmap|path|tree` through the real iframe bridge; that path remains a local preview. Neither route mocks successful research actions. The starter tree and named traces keep their paper on Refresh.

The imported Socratic tutor is bundled with its MIT license alongside the Bruno lesson skill and `open-research-view`. Only the view-opening skill is installed in the verified private cloud plugin. Full tutoring requires the appropriate skills, configured providers/auth/storage and end-to-end validation; its concept-roadmap handler is now implemented. The `Papers` adapter uses **4,876 distinct snapshot works** and OpenAlex; do not report 5,000 imported works. See [host verification](chatgpt-verification.md) for actual checks. Permanent hosting, deployed persistence and the complete live tutoring workflow remain unverified.
