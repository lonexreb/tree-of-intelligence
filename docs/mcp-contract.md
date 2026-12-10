# MCP template contract v1

This contract covers the empty host-connected shell only. Tommy owns plugin packaging, the MCP entrypoint, the host bridge and the empty container. The teammate owns the ASCII engine, all five research views, ingestion (including 5,000 articles), and research backend features. There are no research mocks or domain schemas in this template.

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

`shared/types.ts` defines and validates this envelope. `view` and `data` deliberately leave domain decisions to the teammate. Keep `schemaVersion` stable until a breaking envelope change. Once real content exists, update the text summary in `server/src/app.ts` too.

## Teammate integration points

1. Replace `web/src/Content.tsx` with your view router. It receives `payload` and `bridge`. The existing `web/src/ascii/` is preserved and not rendered by the starter.
2. Implement `server/src/workspace.ts` to return your initial state. Register your additional tools in `server/src/app.ts`.
3. Use `await bridge.app.callServerTool({ name: "your_registered_tool", arguments: { /* your schema */ } })` from the UI. Interpret that tool's result in your component; direct calls return their result and do not automatically reroute the shell.
4. Keep credentials and ingestion on the server. The built app is one self-contained HTML resource with no external fetches, fonts or scripts. The development host alone connects to HTTP.
5. Run `npm run build`, then `npm test`. Restart/reinstall the local plugin after rebuilding so its cached server and HTML are refreshed.

Do not duplicate the ASCII renderer, views, ingestion or backend domain model in the plugin lane. New read/write research tools, authentication, storage and data sizes are decisions for the teammate's work, not implied by this empty envelope.

## Failure behavior

The shell displays connection errors, rejects malformed/unsupported envelopes, and retains the last successful content if Refresh fails. Refresh uses a 10-second request timeout and can be retried. A disconnected host disables Refresh. Rendering the HTML as a standalone page reports that an MCP host is required.

## Verification boundaries

Automated checks exercise the built server over stdio and HTTP, strict input validation, the resource metadata, and a sandboxed browser iframe connected through the official AppBridge. The local preview is labeled **local test host (not ChatGPT)**. Native ChatGPT layout, plugin discovery in a new conversation, authentication and remote deployment require separate host acceptance.

Sources: [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), [OpenAI Extensions](https://developers.openai.com/plugins/build/extensions), [Plugin packaging](https://developers.openai.com/plugins/build/plugins).
