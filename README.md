# Tree of Intelligence — plugin starter

A ChatGPT/Codex plugin with a real MCP server, a conversation-panel entrypoint, and the teammate's research views. The default workspace is empty until backend tools supply research data.

**For coding assistants and teammates:** start with [Developer handoff](docs/developer-handoff.md) and [AGENTS.md](AGENTS.md). PR #10 is merged into `main` (`4a1b7fb`).

## Start developing

Requires Node 24+ and npm.

```sh
npm run setup
npm run dev
```

Open **http://127.0.0.1:3001/?fixture=trace** to preview the teammate's ASCII animation with explicitly labeled sample data. Other preview views: `?fixture=cards`, `?fixture=roadmap`, `?fixture=path`, `?fixture=tree`. These are development fixtures, not OpenAlex/live backend results. Research action buttons still call the real MCP server, so unimplemented tools fail rather than pretending to save or retrieve data.

Open **http://127.0.0.1:3001/** for the empty local MCP test host. It invokes the real server at `/mcp`, reads the HTML resource, and connects the iframe through the MCP Apps bridge. This preview is not ChatGPT; opening `web/dist/index.html` directly cannot provide host capabilities.

## Install the local desktop plugin

Build before installing: the marketplace points to the self-contained generated server bundle.

```sh
npm run build
codex plugin marketplace add .
codex plugin add tree-of-intelligence@tree-of-intelligence-dev
```

Use the Codex CLI bundled with the desktop app if `codex` is not on PATH. Open a new conversation, select **Tree of Intelligence**, and ask: **Open the Tree of Intelligence research workspace.** If the plugin list is stale, restart the desktop app. Local marketplace discovery and UI support depend on the host. The package advertises a `thread` entrypoint; the actual panel placement is host-controlled.

After changing code, rebuild and run the install command again to refresh the installed copy. No public publication is needed for local development. The bundle runs through stdio and requires Node on the host's PATH.

## Connect ChatGPT on the web

**Verified on 2026-12-10:** a private custom MCP connection in ChatGPT Work web (Chrome) opened the real right-side panel and completed Refresh. See [verification evidence and reconnection steps](docs/chatgpt-verification.md). The research backend remains pending.

The same server also exposes Streamable HTTP:

```sh
NODE_ENV=production PORT=3001 node plugin/tree-of-intelligence/dist/server.cjs --http
```

Use a public HTTPS `/mcp` endpoint, or configure Secure MCP Tunnel for the local stdio/HTTP server. In **Plugins → + → Add custom MCP server**, select the corresponding endpoint or Tunnel connection. Localhost and local stdio packages are not accessible from ChatGPT web. For a shared remote package, replace the stdio entry in `mcp.json` with `type: "streamable-http"` and the actual verified HTTPS `url`; keep the compatibility manifest synchronized. The verified private cloud connection is separate from the local stdio package; keep temporary tunnel URLs out of the package manifests.

The listener defaults to `127.0.0.1`; set `HOST` only when required by your hosting environment. This starter is empty and read-only, without authentication. Add authorization before connecting private research or write tools. Development preview is disabled when `NODE_ENV=production`.

## Where to add content

| Owner | Files | Work |
| --- | --- | --- |
| Tommy: plugin shell | `plugin/`, `.agents/plugins/`, `web/src/bridge.ts`, `web/src/main.tsx`, MCP transport and resource registration | Host connection, packaging, empty panel |
| Teammate: research product | `web/src/Content.tsx`, `web/src/ResearchContent.tsx`, `web/src/ascii/`, `web/src/views.tsx`, `data/`, `server/src/workspace.ts`, research tool handlers | ASCII tree, all five views, 5,000-article ingestion, research backend |
| Shared boundary | `shared/types.ts`, `docs/mcp-contract.md` | Small versioned transport envelope; extend by coordination |
| Generated | `server/src/widget_html.ts`, `web/dist/`, `plugin/tree-of-intelligence/dist/` | Run the build; don't edit generated files |

See [the MCP handoff contract](docs/mcp-contract.md). The updated `BanyanAscii` renderer replaces the old grid/tree engine and is used for `trace` payloads. `tree` currently provides search/list UI; the whole-snapshot labeled tree is not implemented. Coordinate research features directly with the teammate; the earlier planning proposals and Issues have been retired.

## Verify

```sh
npm test
```

This builds the package, typechecks both projects, runs the teammate's skill-map checks and MCP protocol tests, and tests the real HTTP/iframe bridge at 360px and 900px, refresh failure/recovery, all five fixture views, and animation progress. The imported renderer currently retains upstream `@ts-nocheck`; passing typechecks does not imply its internals are strictly typed. Browser tests use installed Chrome on macOS by default; set `CHROME_PATH` to your Chrome/Chromium executable on other machines.

The plugin bundle contains its runtime dependencies, so the installed package does not require `node_modules`. Source development uses the two committed lockfiles. Builds inline JavaScript and the IBM Plex Mono font. The Zod override in `web/package.json` ensures the Extensions SDK uses the patched 4.6.7 version.

Existing project constraints remain: preserve prior-work provenance; do not import unlicensed imagery; never commit API keys (`.env*` is ignored). Public submission and permanent hosting remain separate steps. The temporary private ChatGPT connection verifies the empty panel only; research workflows remain pending.

## Main integration (e9fd355)

Main adds the ASCII trace prototype/renderer, five view routes, research types, four fixtures, skill-map checks, and the MIT-licensed Jane Street Socratic tutor with its separate Banyan adaptation. `plugin/skills/` is the source; the build copies the skill and license into the installable package. `PRIOR_WORK.md` records its provenance.

`AGENTS.md` records current coding instructions; `docs/product-reference.md` and `CLAUDE_CODE_CHANGES.md` preserve the earlier product roadmap. Main also adds `data/scripts/build_snapshot.ts` and a test snapshot with **192 unique works** (from the top-200 run after deduplication). The script targets up to 5,000 works; this merge does not run another import or claim that 5,000 have been imported. The snapshot is not wired into research tools yet; only `open_research_panel` / `get_workspace` are registered. Backend, deployment and submission tasks remain pending. The skill's research-tool instructions require those backend tools to be implemented before the complete tutoring flow can run.
