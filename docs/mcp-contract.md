# MCP template contract v1

This contract covers the implemented host shell and its integration with the teammate's research views. Start with [Developer handoff](developer-handoff.md) for branch, setup and ChatGPT connection steps. Tommy owns plugin packaging, the MCP entrypoint, the host bridge and the empty container. The teammate owns the ASCII engine, all five research views, ingestion (including 5,000 articles), and research backend features. The explicit `open_demo_view` tool serves bundled fixtures in both development and production mode, labeled as samples in model-readable text and the panel. Main through `10777e6` adds separate real research/profile handlers and a Worker OAuth entry; their deployment and live acceptance are not established by demo verification.

## Stable host interface

The Adam pilot adds `start_lesson_video({paperId:"W2964121744"})` and `get_lesson_video({paperId:"W2964121744"})`, bringing the tool count to 15. The existing `get_micro_lesson` remains read-only and returns Adam's fixed full-paper package without model generation. `MicroLesson` can carry `reading` (English content, versioned source locators and chapters) and `video` (explicit status and validated HTTPS playback URL). The merged main branch uses text-only get_micro_lesson briefs and show_lesson for other papers; successful text-only host notifications preserve the current panel. All demo markers remain unchanged.

`start_lesson_video` returns the same cards payload and may submit a paid HeyGen generation only for an authenticated local stdio caller. HTTP and Worker are playback/status-only. `get_lesson_video` returns data-only `{video}` and never submits. Provider requests remain server-side, with persistent revision-keyed state and same-process start/poll deduplication; ambiguous submissions are never auto-retried. Operator adoption is a local CLI, not an exposed MCP tool.

Lesson render tools use `${PANEL_URI}/lesson-<12-character HTML hash>`, serving the same resource metadata and bridge. Canonical and demo aliases remain stable in behavior. Media CSP permits only the listed HeyGen asset origins; no nested frame or provider API access is added. The UI validates reading citations, diagrams, video revision, and media URLs before rendering. Video calls have a 60-second request budget while generation itself is asynchronous.

| Surface | Contract |
| --- | --- |
| `open_research_panel` | Strict empty input `{}`; returns `WorkspacePayload`; opens the conversation panel |
| `get_workspace` | Strict empty input `{}`; returns the same envelope; used by empty-workspace Refresh |
| `open_demo_view` | Strict `{view: "trace" \| "cards" \| "roadmap" \| "path" \| "tree"}`; returns the matching sample `WidgetPayload` plus `demo` metadata |
| Canonical resource | `ui://tree-of-intelligence/research-panel` (`PANEL_URI`); retained for the empty entrypoint and compatibility |
| Demo resource alias | `${PANEL_URI}/demo-<hash>`; `<hash>` is the first 12 hexadecimal characters of SHA-256 over the built `WIDGET_HTML` |
| MIME | `text/html;profile=mcp-app` |
| Render tool metadata | `open_research_panel._meta.ui.resourceUri` stays `PANEL_URI`; `open_demo_view._meta.ui.resourceUri` uses the versioned demo alias. The empty entrypoint retains `_meta["openai/ui"].entrypoints = [{"type":"thread"}]` |
| Resource metadata | Both aliases return identical HTML, CSP and available/preferred `fullscreen` display metadata |
| Transport | stdio for local desktop plugins; stateless Streamable HTTP POST `/mcp` for remote hosts |

`thread` requests a conversation entrypoint; the host chooses its actual placement. `fullscreen` is the Extensions display mode used for that entrypoint, not a promise to open a separate browser window. No global/sidebar entrypoint is registered.

ChatGPT uses the resource URI as an HTML cache key. The demo alias changes automatically when rebuilding changes `WIDGET_HTML`; an unchanged build retains the same alias. The two resources share one frontend implementation and bridge. After UI changes, rebuild, restart the server, select **Refresh tools** for the existing ChatGPT connection, and test `open_demo_view` in a new chat. Reloading the same canonical URI can retain cached UI even when the server already serves the latest HTML. See the [cache runbook](chatgpt-verification.md#ui-cache-and-resource-versions) and [official resource guidance](https://developers.openai.com/plugins/build/chatgpt-ui).

These three shell/demo tools are read-only, reject extra input properties, and need neither persistent state nor external API calls. The separate research handlers use providers and an injected store as described below. The two empty-workspace tools return:

```json
{
  "content": [{"type":"text","text":"Tree of Intelligence workspace is ready. No research content has been added."}],
  "structuredContent": {
    "schemaVersion": "1.0",
    "view": "empty",
    "title": "Tree of Intelligence",
    "data": {}
  }
}
```

`shared/types.ts` defines and validates this envelope. `WorkspacePayload.view` is `empty`. The teammate's unchanged `WidgetPayload` union defines `trace`, `cards`, `roadmap`, `path` and `tree`; `PanelPayload` combines both forms. Research results retain their original top-level fields (`lineage`, `lesson`, `roadmap`, `path`), without wrapping them in the empty workspace's `data` field. The frontend validates these shapes and routes them to the teammate's components. Keep `schemaVersion` stable until a breaking envelope change. Once real content exists, update the text summary in `server/src/app.ts` too.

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

The model can select the tool directly from its description, or an installed `open-research-view` skill can map a request to its `view` value. The skill is packaged separately from MCP server registration. Both routes use the demo alias of the shared UI; they do not create separate frontend code or host connections. The panel's buttons call the same tool through `bridge.call`. A validated demo result updates the client-side refresh target so Refresh repeats that view. This state belongs to the individual panel, not to a server-global workspace. Empty-state Refresh still calls `get_workspace({})`.

Demo actions do not stand in for `trace_lineage`, `get_micro_lesson`, `search_papers`, or `save_to_path`. Those real handlers now exist separately. Backend-dependent controls remain disabled for demo payloads even when the real handlers are registered; card navigation and answer reveal remain usable. Real research payloads keep their normal interactions. Do not present a fixture as a successful save, search, authenticated history, or live provider response.

## Implemented research source

### Approved citation-occurrence pilot

Real `trace_lineage` results now rank references by within-paper citation
occurrences from the three versioned full-text sources in
`data/citation-pilot/`. They display up to three matched references at each
main-path step and expand only the strongest. Defaults are 100 steps, 301 nodes
and a 1760 lower boundary. The unchanged 4,876-work snapshot is not a validated
5,000-work historical corpus. Unknown evidence stops the trace; there is no
global-citation fallback. See [pilot acceptance](citation-pilot-verification.md).

`Lineage` adds `rankingBasis`, `rankingScope`, `evidenceSummary`, `yearFloor` and
`stopPaperId`. Occurrence edges carry integer `occurrences`, optional `tied`,
and versioned HTTPS source/locator evidence; weights normalize over displayed
references. Additional stop reasons distinguish `missing-evidence`,
`partial-evidence`, `out-of-corpus` and `cycle`. A stronger or tied unresolved
reference prevents continuation. Old sample payloads remain compatible and
labeled; these optional fields do not change the top-level envelope.

The real trace tool uses `${PANEL_URI}/trace-<first12 SHA256(WIDGET_HTML)>`,
registered alongside canonical, demo and lesson resources with identical HTML,
CSP and display metadata. The entrypoint remains `{}` and canonical. Refresh
tools and open a new host conversation after an authorized installation or
deployment; local acceptance does not establish installed-host acceptance.

`server/src/app.ts` registers the following nine additional tools from main through `10777e6`, for **12 total tools** including the shell/demo tools. Its actual Zod schemas are authoritative; use them when adding callers.

| Tool | Result | Access/configuration |
| --- | --- | --- |
| `search_papers` | `{papers}`; snapshot/OpenAlex lookup | Signed-out access supported |
| `trace_lineage` | `{view: "trace", lineage, levels?}` | Signed-out access supported; optional learner context |
| `get_micro_lesson` | Adam: `{view: "cards", lesson}`; other papers: a text-only brief | Signed-out; no OpenAI server key |
| `show_lesson` | `{view: "cards", lesson}` | Validates host-authored cards; preserves Adam reading and video |
| `save_to_path` | `{path}`; `attemptId` is required | Authenticated learner; writes path/check state |
| `get_study_path` | `{view: "path", path}` | Authenticated learner |
| `log_interaction` | `{ok: true}` | App-only, authenticated learner; writes usage state |
| `get_profile` | `{id}` | Authenticated learner |
| `whats_new` | `{papers}` containing recent arXiv entries; optional `branches` (up to four) and `days` (1–14, default 7) | Signed-out access supported; no arXiv key; one-hour cache |
| `build_roadmap` | `{view: "roadmap", roadmap}`; `goal` (2–120 chars), optional `branches` (up to six), optional `learnerContext` | Signed-out access supported; selects from the bundled snapshot |

The Node entry uses `fileStore` at `~/.banyan-tree/store.json`, overridden by `BANYAN_STORE`. Stdio defaults to learner `local`; HTTP remains signed out unless `BANYAN_LOCAL_USER` is set. The lower-level `createServer()` fallback remains in memory. Public demo tunnels use a fresh dedicated store file as well as unset provider keys and learner override; signed-out HTTP must not read a developer's existing cache. `server/src/worker.ts` separately supplies OAuth 2.1/GitHub and `OAUTH_KV`. Actual KV, OAuth client/callback, secrets and deployment require setup and live verification. `open_banyan` remains absent; `build_roadmap` is implemented.

## Teammate integration points

1. Continue building your views in `web/src/ResearchContent.tsx` / `web/src/views.tsx`. `Content.tsx` routes the empty and research states. The teammate's `BanyanAscii` is used for trace results.
2. Register additional tools in `server/src/app.ts`. Keep the initial workspace empty while implementing them, or change `server/src/workspace.ts` from `Promise<WorkspacePayload>` to `Promise<PanelPayload>` when returning a supported research state; update the empty-state text and protocol expectations at the same time.
3. Use `await bridge.app.callServerTool({ name: "your_registered_tool", arguments: { /* your schema */ } })` from the UI. For render tools, prefer `bridge.call(name, arguments)`: it routes valid `view` results through the same shell and returns structured data. Data-only tools return their data without changing the view. Raw `app.callServerTool` results do not automatically reroute.
4. Keep credentials and ingestion on the server. The built app is one self-contained HTML resource with no external fetches, fonts or scripts. The development host alone connects to HTTP.
5. Run `npm run build`, then `npm test`. Restart/reinstall the local plugin after rebuilding so its cached server and HTML are refreshed.

The renderer and views from main are reused; do not duplicate them in the plugin lane. New read/write research tools, authentication, storage and data sizes are decisions for the teammate's work, not implied by this empty envelope.

## Failure behavior

The shell displays connection errors, rejects malformed/unsupported envelopes, and retains the last successful content if Refresh fails. Refresh uses a 10-second request timeout and can be retried. A disconnected host disables Refresh. Rendering the HTML as a standalone page reports that an MCP host is required.

## Verification boundaries

The final `10777e6` integration passed build/typechecks/skill-map checks, **12 server tests** and **24 browser tests**. Protocol tests isolate `BANYAN_STORE` for stdio and HTTP. Coverage includes research logic, all five demos, Refresh/retry, overlapping requests, telemetry during rendering, both local-response completion orders and disabled demo controls. Worker `wrangler deploy --dry-run` passed without deployment. A remote SDK recheck found all 12 tools, called all five fixed demos successfully, confirmed signed-out `get_profile`, and matched the demo HTML hash to the UI already observed in ChatGPT. This was a protocol recheck, not a new visual or live-provider test.

On 2026-12-10, direct inspection of ChatGPT Work web in Chrome confirmed the actual `oaiusercontent.com` panel for the empty entrypoint, all five natural-language demo requests and explicit skill invocation. After the backend/UI merge, a fresh chat loaded the new six-card UI with diagrams; answer/send/save/quiz controls were disabled, answer reveal worked, and Refresh preserved Cards/Connected. A Chinese request also opened the updated ASCII trace with sample levels/focus/due markers. The Node process had provider keys and its local learner override unset. See [host verification](chatgpt-verification.md) for exact prompts and observations. Separate manual thread-menu launch, native desktop rendering, GitHub OAuth, provider calls and live research workflows remain unverified.

Sources: [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), [OpenAI Extensions](https://developers.openai.com/plugins/build/extensions), [Plugin packaging](https://developers.openai.com/plugins/build/plugins).

## Current integration boundary

The five sample views are reachable with `open_demo_view`. Nine real research/profile handlers are implemented as listed above; only `open_banyan` remains pending among the planned view-opening tools. The development host can also replay `?fixture=trace|cards|roadmap|path|tree` through the real iframe bridge; that path remains a local preview. Neither route mocks successful research actions. Empty-state Refresh remains connected to `get_workspace`.

The imported Socratic tutor is bundled with its MIT license alongside the Bruno lesson skill and `open-research-view`. Only the view-opening skill is installed in the verified private cloud plugin. Full tutoring requires the appropriate skills, configured providers/auth/storage and end-to-end validation; its concept-roadmap handler is now implemented. The `Papers` adapter uses **4,876 distinct snapshot works** and OpenAlex; do not report 5,000 imported works. See [host verification](chatgpt-verification.md) for actual checks. Permanent hosting, deployed persistence and the complete live tutoring workflow remain unverified.
