# Developer handoff: continue inside the MCP plugin

The **local development template is complete**. It provides a runnable MCP server, an installable local plugin, one host-connected React shell and the teammate's five research view routes. **The empty panel is verified in ChatGPT Work web (Chrome)** as of 2026-12-10, including Refresh. The research backend is not implemented by this template. See [host verification and reconnection](chatgpt-verification.md).

This is an implementation handoff, not a new proposal or approval gate. The team will coordinate hackathon tasks directly.

## Get the integrated code

The integration from **`tommy-frontend`**, [PR #10](https://github.com/lonexreb/tree-of-intelligence/pull/10), is merged into **`main`** (`4a1b7fb`). Use the team's normal main-based workflow and preserve uncommitted changes when updating your checkout.

From the repository root, with Node 24+:

```sh
npm run setup
npm run dev
```

- `http://127.0.0.1:3001/`: empty workspace through the real MCP test host.
- `http://127.0.0.1:3001/?fixture=trace`: the teammate's ASCII animation.
- Other fixture values: `cards`, `roadmap`, `path`, `tree`.
- The fixture banner identifies sample data. Buttons still call real MCP tools; an unimplemented research action is expected to fail, not save mock data.
- `npm run dev` builds once. Stop and restart it after editing source; it is not a hot-reload server. If port 3001 is occupied, stop your existing preview or use `PORT=3003 npm run dev` and open that port.
- Do not open `web/dist/index.html` directly to test host interactions: it needs an MCP host.

## What exists and what remains

| Area | Current status |
| --- | --- |
| MCP transport | Working local stdio and stateless Streamable HTTP POST `/mcp` |
| Registered tools | `open_research_panel({})` and `get_workspace({})` only |
| UI resource | `ui://tree-of-intelligence/research-panel`, self-contained HTML |
| Conversation entrypoint | `thread` metadata registered; actual layout is host-controlled |
| Plugin package | Local package v0.1.1 was installed and enabled on Tommy's machine; teammates install their own copy |
| Research UI | Trace animation, cards, roadmap, path skill map and tree search/list integrated |
| Whole-tree layout | Full labeled snapshot tree is still pending |
| Research tools | Search, lineage, lessons, roadmap and persistent study-path handlers still pending |
| Data | OpenAlex importer exists; committed test snapshot contains 192 distinct works, not 5,000 |
| Tutor skill | Packaged with its MIT license; full workflow depends on the missing research tools |
| ChatGPT acceptance | Private HTTPS MCP connection, right-side panel and Refresh verified in ChatGPT Work web / Chrome on 2026-12-10 |

The integrated build passed web/server typechecks, skill-map checks, 2 MCP protocol tests and 9 browser tests. The upstream ASCII renderer still has `@ts-nocheck`; this does not establish strict typing of its internals.

## Where your code goes

| Change | Source location |
| --- | --- |
| Research backend / register tools | `server/src/app.ts`; extract helpers into server modules as needed |
| Initial workspace data | `server/src/workspace.ts` |
| View routing and trace interaction | `web/src/ResearchContent.tsx` |
| Cards, roadmap, path, tree search UI | `web/src/views.tsx` |
| ASCII animation | `web/src/ascii/BanyanAscii.ts` |
| Shared TypeScript result types | `shared/types.ts` |
| Runtime validation of UI results | `web/src/payload.ts` |
| Snapshot import and compact data | `data/scripts/build_snapshot.ts`, `data/snapshot.json` |
| Plugin manifests | `plugin/tree-of-intelligence/plugin.json`, `mcp.json`, and compatibility files |
| Tutor skill source | `plugin/skills/socratic-tutor/` |

`main.tsx` and `bridge.ts` already establish one host connection. Reuse it. Do not add another MCP App instance inside a research view or replace the integrated app with the old standalone prototype.

## Add a research tool without changing the shell

1. Implement the actual provider/snapshot logic in the server. Keep the existing empty entrypoint working while adding tools incrementally.
2. Register the tool in `server/src/app.ts` with its input schema, accurate description and read/write annotations. Render tools also need `_meta.ui.resourceUri` pointing to the existing `PANEL_URI`. Data-only tools do not need UI metadata.
3. Return the existing `WidgetPayload` form in `structuredContent`, plus a useful text result in `content`. For example, after computing a real `Lineage`, a trace result uses `{ view: "trace", lineage }`. Do not wrap it in `{ schemaVersion, data: ... }`; that envelope belongs to the separate empty workspace state.
4. From the UI, call `await bridge.call("trace_lineage", { paper: query })`. This reroutes a valid render result and returns structured data for data-only results. The existing view components already receive this caller. Raw `app.callServerTool` returns the response but does not automatically switch views.
5. Keep `shared/types.ts` and `web/src/payload.ts` aligned if you extend the payload, then update fixtures and relevant checks. The old contract excerpt in the product reference is not a replacement for these files.

Current view calls include `trace_lineage`, `get_micro_lesson`, `search_papers`, and `save_to_path`; the tutor also expects roadmap and study-path tools. The intended domain tool contracts are in the historical product reference; confirm actual inputs against `ResearchContent.tsx` and `views.tsx` as you implement them.

If you want the entrypoint itself to return research content, change `getWorkspace()`'s return annotation from `WorkspacePayload` to `PanelPayload`, return a supported research shape, and update the server's empty-workspace text and protocol tests. It is also valid to leave the entrypoint empty and open research through separate render tools.

The compact snapshot rows are **not** full `Paper` objects: build a server-side adapter for fields such as `url` and `inSnapshot`, and resolve referenced works when constructing a lineage. A reference ID outside the snapshot is not a complete paper and must not be fabricated.

## Build, test and refresh the installed copy

```sh
npm test
npm run build
codex plugin marketplace add .
codex plugin add tree-of-intelligence@tree-of-intelligence-dev
```

Use the desktop-bundled Codex CLI if `codex` is not on PATH. For browser tests, set `CHROME_PATH` if Chrome/Chromium is not at the default macOS location.

The build generates `server/src/widget_html.ts`, `web/dist/`, `plugin/tree-of-intelligence/dist/`, and the package's `skills/` directory. Edit source files, not these outputs. The installable package root is **`plugin/tree-of-intelligence/`**, not `plugin/`; the latter also contains skill source.

After changing an installed package, rebuild and reinstall. If the host keeps a version-cached copy, increment the version in both portable and compatibility plugin manifests, then reinstall and start a new conversation. Keep the skill's license when packaging.

## Reproduce the ChatGPT connection

The private ChatGPT connection has been verified against a temporary HTTPS tunnel. Follow the [tested runbook](chatgpt-verification.md) to reconnect or reproduce it; the local preview alone is not host acceptance.

1. Build the server. For HTTP, run `NODE_ENV=production PORT=3001 node plugin/tree-of-intelligence/dist/server.cjs --http`.
2. Provide a public HTTPS endpoint for `/mcp`, or configure Secure MCP Tunnel to reach the local stdio/HTTP server. Do not invent an endpoint in a manifest.
3. In ChatGPT, open **Plugins → + → Add custom MCP server**. Select the endpoint or Tunnel connection, configure authentication appropriately, create the plugin and inspect discovered tools.
4. Install it, start a new conversation, select the plugin with `@`, and ask it to open the research workspace. Verify native rendering and an actual tool round trip.
5. After changing tools or UI resources, restart/deploy the server, Refresh the ChatGPT connection metadata, and test in a new conversation.

Public directory submission is a separate step; it is not required to continue local development. Permanent hosting, private-data authorization, production writes and submission are not completed by the template. The cloud custom MCP registration connects the server; it does not upload the local package's tutor skill.

Official references: [Plugin packaging](https://developers.openai.com/plugins/build/plugins), [Connect and test in ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt). Exact local interfaces: [MCP contract](mcp-contract.md).
