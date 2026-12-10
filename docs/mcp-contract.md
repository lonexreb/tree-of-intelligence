# MCP template contract v1

This contract covers the implemented host shell and its integration with the teammate's research views. Start with [Developer handoff](developer-handoff.md) for branch, setup and ChatGPT connection steps. Tommy owns plugin packaging, the MCP entrypoint, the host bridge and the empty container. The teammate owns the ASCII engine, all five research views, ingestion (including 5,000 articles), and research backend features. The explicit `open_demo_view` tool serves bundled fixtures in both development and production mode, labeled as samples in model-readable text and the panel. Real research tools remain separate.

## Stable host interface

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

All three tools are read-only and reject extra input properties. The current server has no persistence and no external API dependencies. The two empty-workspace tools return:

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

Demo actions do not register fake `trace_lineage`, `get_micro_lesson`, `search_papers`, or `save_to_path` handlers. Backend-dependent controls are disabled for demo payloads; card navigation and answer reveal remain usable. Real research payloads keep their normal interactions. Do not present a fixture as a successful save, search, authenticated history, or live provider response.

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

The final automated run passed the build, typechecks, skill-map checks, 2 protocol tests, and 21 browser tests. Coverage includes stdio/HTTP tool contracts, strict inputs, resource metadata, all five demo views, refresh/retry behavior, overlapping-request handling, and disabled demo backend controls through the official AppBridge. The local preview is labeled **local test host (not ChatGPT)**.

On 2026-12-10, direct inspection of ChatGPT Work web in Chrome confirmed the actual `oaiusercontent.com` side panel for the empty entrypoint and all five demos requested in natural language. Empty-panel Refresh, Cards Next, and a shell view switch also worked. After adding `open-research-view` to the existing private plugin, an explicit skill request in a fresh chat displayed Cards. The final demo-alias recheck confirmed the latest UI, disabled Save to path, working Next card, and Refresh preserving Cards and Connected. See [host verification](chatgpt-verification.md) for exact prompts, release differences, and observations. This proves sample-view integration; separate manual thread-menu launch, native desktop rendering, authentication and live research workflows remain unverified.

Sources: [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), [OpenAI Extensions](https://developers.openai.com/plugins/build/extensions), [Plugin packaging](https://developers.openai.com/plugins/build/plugins).

## Current integration boundary

The five research views are reachable with `open_demo_view`, but the real research tools (`trace_lineage`, `search_papers`, `get_micro_lesson`, `build_roadmap`, `save_to_path`, `get_study_path`, `open_banyan`) remain pending. The development host can also replay `?fixture=trace|cards|roadmap|path|tree` through the real iframe bridge; that path remains a local preview. Neither route mocks successful research actions. Empty-state Refresh remains connected to `get_workspace`.

The imported Socratic tutor is bundled with its MIT license alongside the Bruno lesson skill and `open-research-view`. The full tutoring workflow depends on the pending research tools. Main includes an OpenAlex import script and a 192-work test snapshot; the 5,000-work run and server integration are still pending. See [host verification](chatgpt-verification.md) for actual ChatGPT checks, including whether the skill was installed and invoked. Real search/lineage tools, persistence, permanent hosting and the complete tutoring workflow remain pending.
