# Tree of Intelligence — teammate handoff

Read `AGENTS.md` and `docs/developer-handoff.md`, then `README.md` and `docs/mcp-contract.md` for the current scope and runnable plugin. The user explicitly assigned the ASCII engine, all five research views, ingestion of 5,000 articles and research backend features to the teammate. Tommy is providing the empty plugin/MCP shell; do not duplicate that work in a standalone page.

- Add your UI through `web/src/Content.tsx`. It receives the workspace envelope and the live MCP bridge. Main's `BanyanAscii` renderer and five views are connected through `ResearchContent.tsx`; keep using this single App bridge.
- Add initial data through `server/src/workspace.ts`; add research tools in `server/src/app.ts`.
- Keep `open_research_panel`, its `{}` input, the resource URI and the thread-entrypoint metadata stable. Coordinate changes to `shared/types.ts`.
- Use `bridge.call(name, args)` for research actions so render results switch views. Raw `bridge.app.callServerTool` does not automatically reroute the shell. Keep provider keys, ingestion and persistence server-side.
- `npm run dev` builds the plugin and serves a local MCP test host. `npm test` verifies the protocol and browser bridge. A local test host is not proof of ChatGPT integration.
- `server/src/widget_html.ts` and plugin `dist/` are generated. Rebuild and reinstall the plugin to update the host's cached copy.
- Preserve prior-work provenance and licensing; do not commit secrets or unlicensed photographs.

Ownership is assigned to people and components, not to whichever coding assistant is used. The root `AGENTS.md` contains current coding instructions. `docs/product-reference.md` and `CLAUDE_CODE_CHANGES.md` preserve historical design context, not active lane restrictions or implementation status.

For the teammate's animation preview, run `npm run dev` and open `http://127.0.0.1:3001/?fixture=trace`. Fixture replay happens only in the development host. Production HTML does not include the fixture data. Skill source stays under `plugin/skills/`; the build copies it and its license into `plugin/tree-of-intelligence/skills/`.
