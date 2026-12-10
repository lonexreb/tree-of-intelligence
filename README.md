# Tree of Intelligence

A ChatGPT/Codex plugin that traces a research paper’s references on an animated ASCII tree. Open it on a saved citation trace of *Attention Is All You Need*, then enter a paper title, arXiv ID, or DOI to draw another tree.

**For coding assistants and teammates:** start with [Developer handoff](docs/developer-handoff.md) and [AGENTS.md](AGENTS.md). PR #10 is merged into `main` (`4a1b7fb`).

## Start developing

Requires Node 24+ and npm.

```sh
npm run setup
npm run dev
```

Open **http://127.0.0.1:3001/?fixture=trace** to preview the teammate's ASCII animation with explicitly labeled sample data. Other preview views: `?fixture=cards`, `?fixture=roadmap`, `?fixture=path`, `?fixture=tree`. These are development fixtures, not OpenAlex/live backend results. Preview actions use actual MCP handlers and depend on server configuration; they never pretend to save or retrieve data.

Open **http://127.0.0.1:3001/** for the local MCP test host. It invokes the real server at `/mcp`, reads the HTML resource, and connects the iframe through the MCP Apps bridge. This preview is not ChatGPT; opening `web/dist/index.html` directly cannot provide host capabilities.

## Open the research tree

| Example request | MCP call |
| --- | --- |
| “Open the Tree of Intelligence.” | `open_research_panel({})` |
| “Trace the roots of 2006.11239.” | `trace_lineage({"paper":"2006.11239"})` |

The panel has one tree and a paper lookup. Refresh keeps the selected paper. The
**Open Research View** skill routes named papers to the real trace tool. The
previous fixed demos remain available through explicit `open_demo_view` calls.

Attention, ResNet, and BERT ship with saved citation traces generated from the bundled
snapshot and OpenAlex. These entries are valid for that snapshot; reproduce them with
`node server/scripts/warm-lineages.ts`. Other successful traces are cached for seven days
by paper ID and depth. Learner levels are loaded for each request.
For hosted verification and cache troubleshooting, see the [host runbook](docs/chatgpt-verification.md).

## Research backend status

Main through `10777e6` supplies nine research/profile handlers: `search_papers`, `trace_lineage`, `get_micro_lesson`, `save_to_path`, `get_study_path`, `log_interaction`, `get_profile`, `whats_new`, and `build_roadmap`. With the three shell/demo tools and the lesson renderer, the integrated server registers **13 tools**. Lookup and roadmaps use the **4,876-paper snapshot**; lookup can fall back to OpenAlex, the host model writes lessons, and `whats_new` fetches arXiv without a key and caches responses for one hour.

The Node entry persists state to `~/.banyan-tree/store.json` (`BANYAN_STORE` overrides the path). Stdio uses learner `local` by default; HTTP stays signed out unless `BANYAN_LOCAL_USER` is explicitly set. The Cloudflare Worker separately implements OAuth 2.1 with GitHub sign-in and uses `OAUTH_KV` storage.

This source merge does not provision KV, configure provider/GitHub secrets, deploy a Worker, or validate the full authenticated workflow in ChatGPT. `server/wrangler.jsonc` still contains a KV namespace placeholder. `build_roadmap` is implemented; only `open_banyan` remains unregistered among the planned view-opening tools. The five fixed sample views remain available through `open_demo_view`. See [backend setup and handoff](docs/developer-handoff.md#research-backend-source-and-deployment-boundary).

## Install the local desktop plugin

Build before installing: the marketplace points to the self-contained generated server bundle.

```sh
npm run build
codex plugin marketplace add .
codex plugin add tree-of-intelligence@tree-of-intelligence-dev
```

Use the Codex CLI bundled with the desktop app if `codex` is not on PATH. Open a new conversation, select **Tree of Intelligence**, and ask: **Trace the roots of 2006.11239 using Tree of Intelligence.** If the plugin list is stale, restart the desktop app. Local marketplace discovery and UI support depend on the host. The package advertises a `thread` entrypoint; the actual panel placement is host-controlled.

After changing code, rebuild and run the install command again to refresh the installed copy. No public publication is needed for local development. The bundle runs through stdio and requires Node on the host's PATH.

## Connect ChatGPT on the web

**Verified on 2026-12-10:** the private custom MCP connection in ChatGPT Work web (Chrome) opened all five sample views from natural language and Cards from explicit skill invocation. The last host check, against the merge through `57feb78`, loaded the six-card UI with diagrams, disabled demo answer/save/quiz controls, working answer reveal and Refresh preserving Cards/Connected. A Chinese request opened the ASCII trace with sample levels, focus and due markers. The subsequent `10777e6` integration passed a remote protocol recheck of all 12 tools and all five demos; its UI hash matches that earlier visual check. No additional native visual check is claimed. See [exact prompts, observations, and reconnection steps](docs/chatgpt-verification.md). The checked Node server was signed out with provider keys unset; this does not validate live research or GitHub OAuth.

The same server also exposes Streamable HTTP:

```sh
NODE_ENV=production PORT=3001 node plugin/tree-of-intelligence/dist/server.cjs --http
```

For an anonymous tree-only connection, pass `--public-tree` with `--http`. This
advertises paper search, trace, open, and refresh with `noauth`. Keep OAuth-backed
learner tools on the configured Worker.

Use a public HTTPS `/mcp` endpoint, or configure Secure MCP Tunnel for the local stdio/HTTP server. In **Plugins → + → Add custom MCP server**, select the corresponding endpoint or Tunnel connection. Localhost and local stdio packages are not accessible from ChatGPT web. For a shared remote package, replace the stdio entry in `mcp.json` with `type: "streamable-http"` and the actual verified HTTPS `url`; keep the compatibility manifest synchronized. The verified private cloud connection is separate from the local stdio package; keep temporary tunnel URLs out of the package manifests.

The Node listener defaults to `127.0.0.1`; set `HOST` only when required by your hosting environment. The starter tree and sample-view tool are read-only and need no provider keys. The separate Worker entry owns GitHub OAuth and KV-backed research state; the Node tunnel is not a Worker OAuth deployment. `BANYAN_LOCAL_USER` is for local development, not a public shared identity. Development preview is disabled when `NODE_ENV=production`; the explicit demo MCP tool remains available.

When updating the frontend, rebuild and restart the server, select **Refresh tools** on the existing ChatGPT connection, then trace a paper in a new chat. Real traces and explicit demos use HTML-hash resource aliases to avoid stale cached UI. The thread entrypoint keeps its original URI. See the [cache runbook](docs/chatgpt-verification.md#ui-cache-and-resource-versions) if the live endpoint is current but ChatGPT still shows an old panel.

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

The final `10777e6` integration passed build/typechecks/skill-map checks, **12 server tests** and **24 browser tests**, plus `wrangler deploy --dry-run` without deployment. Protocol tests use isolated temporary stores. Coverage includes MCP contracts, research logic, all five demos, overlapping requests, telemetry during rendering and disabled demo controls. A remote SDK recheck verified 12 tools, all five demos, signed-out profile behavior and the unchanged UI hash. The renderer retains upstream `@ts-nocheck`; browser tests use installed Chrome by default (`CHROME_PATH` overrides it).

The plugin bundle contains its runtime dependencies, so the installed package does not require `node_modules`. Source development uses the two committed lockfiles. Builds inline JavaScript and the IBM Plex Mono font. The Zod override in `web/package.json` ensures the Extensions SDK uses the patched 4.6.7 version.

Existing project constraints remain: preserve prior-work provenance; do not import unlicensed imagery; never commit API keys (`.env*` is ignored). Public submission and permanent hosting remain separate steps. See [host verification](docs/chatgpt-verification.md) for observed ChatGPT results; deployment and live research workflow verification remain outstanding.

## Integrated source and provenance

Main adds the ASCII trace prototype/renderer, five view routes, research types, four fixtures, skill-map checks, and the MIT-licensed Jane Street Socratic tutor with its separate Banyan adaptation. `plugin/skills/` is the source; the build copies the skill and license into the installable package. `PRIOR_WORK.md` records its provenance.

`AGENTS.md` records current coding instructions; `docs/product-reference.md` and `CLAUDE_CODE_CHANGES.md` preserve the earlier product roadmap. Main through `10777e6` includes **4,876 unique snapshot works**, replacing the earlier 192-work test snapshot; do not round that count up to 5,000. The `Papers` adapter uses it for lookup and roadmap selection. The server combines three shell/demo tools with nine research/profile handlers. Worker deployment, provider/auth setup, complete tutoring verification, `open_banyan`, and submission remain outstanding.
