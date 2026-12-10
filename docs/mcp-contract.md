# MCP template contract v1

This contract covers the implemented host shell and its integration with the teammate's research views. Start with [Developer handoff](developer-handoff.md) for branch, setup and ChatGPT connection steps. Tommy owns plugin packaging, the MCP entrypoint, the host bridge and the empty container. The teammate owns the ASCII engine, all five research views, ingestion (including 5,000 articles), and research backend features. Main now contributes the research domain types and UI. Its explicitly labeled fixtures are available only in the development host; the production server does not fabricate research results.

## Stable host interface

| Surface | Contract |
| --- | --- |
| `open_research_panel` | Strict empty input `{}`; returns `WorkspacePayload`; opens the conversation panel |
| `get_workspace` | Strict empty input `{}`; returns the same envelope; used by Refresh |
| Resource | `ui://tree-of-intelligence/research-panel` |
| MIME | `text/html;profile=mcp-app` |
| Tool metadata | `_meta.ui.resourceUri` references the resource; `_meta["openai/ui"].entrypoints = [{"type":"thread"}]` |
| Resource metadata | `_meta["openai/ui"]` sets available/preferred display mode to `fullscreen` |
| Transport | stdio for local desktop plugins; stateless Streamable HTTP POST `/mcp` for remote hosts |

`thread` requests a conversation entrypoint; the host chooses its actual placement. `fullscreen` is the Extensions display mode used for that entrypoint, not a promise to open a separate browser window. No global/sidebar entrypoint is registered.

Both tools are read-only and accept no extra properties. The current server has no persistence and no external API dependencies. It returns:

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

Automated checks exercise the built server over stdio and HTTP, strict input validation, the resource metadata, and a sandboxed browser iframe connected through the official AppBridge. The local preview is labeled **local test host (not ChatGPT)**. On 2026-12-10, a private custom MCP connection in ChatGPT Work web / Chrome opened the right-side panel through `open_research_panel`; Refresh returned to its enabled, Connected state. This was observed directly in the ChatGPT UI, including its `oaiusercontent.com` sandbox. See [host verification](chatgpt-verification.md). Separate manual thread-menu launch, native desktop rendering, authentication and research workflows remain unverified.

Sources: [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), [OpenAI Extensions](https://developers.openai.com/plugins/build/extensions), [Plugin packaging](https://developers.openai.com/plugins/build/plugins).

## Current integration boundary

The five research views are present, but their tools (`trace_lineage`, `search_papers`, `get_micro_lesson`, `build_roadmap`, `save_to_path`, `get_study_path`, `open_banyan`) are not implemented by this merge. The development host can replay `?fixture=trace|cards|roadmap|path|tree` through the real iframe bridge; the banner labels those results as samples. It does not mock successful research actions. Empty-state Refresh remains connected to `get_workspace`.

The imported Socratic tutor is bundled with its MIT license. Its full workflow depends on the pending research tools. Main includes an OpenAlex import script and a 192-work test snapshot; the 5,000-work run and server integration are still pending. Empty-panel rendering is verified in ChatGPT Work web. Real search/lineage tools, persistence, permanent hosting and the complete tutoring workflow remain pending.
