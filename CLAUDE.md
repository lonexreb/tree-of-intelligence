# Tree of Intelligence — teammate handoff

Read `README.md` and `docs/mcp-contract.md` for the current scope and runnable plugin. The user explicitly assigned the ASCII engine, all five research views, ingestion of 5,000 articles and research backend features to the teammate. Tommy is providing the empty plugin/MCP shell; do not duplicate that work in a standalone page.

- Add your UI through `web/src/Content.tsx`. It receives the workspace envelope and the live MCP bridge. Existing ASCII files are preserved.
- Add initial data through `server/src/workspace.ts`; add research tools in `server/src/app.ts`.
- Keep `open_research_panel`, its `{}` input, the resource URI and the thread-entrypoint metadata stable. Coordinate changes to `shared/types.ts`.
- Use `bridge.app.callServerTool` for server actions. Keep provider keys, ingestion and persistence server-side.
- `npm run dev` builds the plugin and serves a local MCP test host. `npm test` verifies the protocol and browser bridge. A local test host is not proof of ChatGPT integration.
- `server/src/widget_html.ts` and plugin `dist/` are generated. Rebuild and reinstall the plugin to update the host's cached copy.
- Preserve prior-work provenance and licensing; do not commit secrets or unlicensed photographs.

Ownership is assigned to people and components, not to whichever coding assistant is used. There is no tracked project `AGENTS.md` at this baseline; do not rely on the absent file referenced in earlier planning.
