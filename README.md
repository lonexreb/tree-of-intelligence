# Tree of Intelligence — plugin starter

### Citation-occurrence pilot

`trace_lineage` now ranks references by mentions **within the citing paper**, shows three matched references at each step and follows one strongest path. Versioned HTML evidence is bundled for Transformer, GNMT and Bahdanau; unavailable/partial evidence, corpus gaps, cycles and limits stop explicitly. There is no silent global-citation fallback. The corpus remains **4,876 works**, with dated coverage **1930–2026**; 5,000 AI/mathematics works spanning the requested 1760–2026 window remain the ingestion target. See [the approved plan](docs/citation-trace-plan.md) and [pilot reproduction](data/citation-pilot/README.md). Parser tests require Python 3 and run with `npm run test:data`.

A ChatGPT/Codex plugin with a real MCP server, a conversation-panel entrypoint, and the teammate's research views. The default workspace is empty; `open_demo_view` opens five views with explicitly labeled sample data. Main now also provides research-backend and GitHub OAuth source; deployment and complete live-workflow verification remain separate from the verified demos.

**For coding assistants and teammates:** start with [Developer handoff](docs/developer-handoff.md) and [AGENTS.md](AGENTS.md). PR #10 is merged into `main` (`4a1b7fb`).

## Start developing

### Adam full-paper/video pilot

The Adam pilot adds an English, curated, source-linked reading of arXiv:1412.6980v9, eleven reading chapters, six introduction cards, and an interactive scalar Adam example. `get_micro_lesson({paperId:"W2964121744"})` opens it without an OpenAI key. In local development, open `http://127.0.0.1:3001/?lesson=adam` to exercise the real tool route. This is a curated pilot, not a general PDF ingestion pipeline; other papers use the host-authored lesson brief → show_lesson flow.

Teach me opens the lesson and reuses its video state. `start_lesson_video` submits a HeyGen job only in authenticated local stdio; `get_lesson_video` only checks an existing job. HTTP/Worker serve operator-generated videos. There are now **15 registered tools**. Missing configuration and pending/failed video states remain explicit. A connected HeyGen chat plugin does not give the MCP server API credentials. Use the [operator commands](server/scripts/README.md) to attach a completed sample, or configure `HEYGEN_API_KEY` privately for local generation. The completed English sample and its verification are recorded in [video production](docs/adam-video-production.md). See the [scope/acceptance record](docs/adam-video-plan.md) and [English script and production prompt](docs/adam-video-script.md).

Live video generation and host playback acceptance are recorded separately from mock-backed tests. No deployment or publication is implied by this source change.

Requires Node 24+ and npm.

```sh
npm run setup
npm run dev
```

Open **http://127.0.0.1:3001/?fixture=trace** to preview the teammate's ASCII animation with explicitly labeled sample data. Other preview views: `?fixture=cards`, `?fixture=roadmap`, `?fixture=path`, `?fixture=tree`. These are development fixtures, not OpenAlex/live backend results. Preview actions use actual MCP handlers and depend on server configuration; they never pretend to save or retrieve data.

Open **http://127.0.0.1:3001/** for the empty local MCP test host. It invokes the real server at `/mcp`, reads the HTML resource, and connects the iframe through the MCP Apps bridge. This preview is not ChatGPT; opening `web/dist/index.html` directly cannot provide host capabilities.

## Open a view in ChatGPT or Codex

Enable the connected Tree of Intelligence plugin, then ask in natural language:

| Example request | MCP call |
| --- | --- |
| “Show the ASCII knowledge tree demo.” / “打开知识树演示。” | `open_demo_view({"view":"trace"})` |
| “Switch to the learning cards demo.” | `open_demo_view({"view":"cards"})` |
| “Show the sample learning roadmap.” | `open_demo_view({"view":"roadmap"})` |
| “Show the sample study progress.” | `open_demo_view({"view":"path"})` |
| “Open the paper browser demo.” | `open_demo_view({"view":"tree"})` |

The model chooses the tool from its description; the returned `view` selects an existing component in the shared side panel. You can also use the panel's view buttons. Refresh preserves the selected demo without storing shared server state. The animated ASCII tree is `trace`; `tree` is the paper search/list shell.

For explicit skill use, select the installed **Open Research View** skill or write **Use the open-research-view skill to show cards.** That request was verified in a fresh ChatGPT Work conversation. Host picker/mention syntax varies. Source lives in [`plugin/skills/open-research-view/`](plugin/skills/open-research-view/SKILL.md). The local v0.2.0 package includes it with the existing Bruno and Socratic skills. The private cloud plugin v1.1.0 has the view-opening skill installed; Bruno/Socratic remain local-package skills. Registering an MCP URL alone does **not** install skills. See [host verification](docs/chatgpt-verification.md) for the tested scope.

All five demos use fixed bundled fixtures, visibly marked **Demo · sample data, not live research**. They do not analyze an arbitrary requested paper, load personal progress, search live papers, or save data. Backend-dependent demo controls stay disabled even when real handlers are available; card navigation and answer reveal remain usable. Real research tools reuse the components and bridge with non-demo payloads.

## Research backend status

Main through `10777e6` supplies nine research/profile handlers: `search_papers`, `trace_lineage`, `get_micro_lesson`, `save_to_path`, `get_study_path`, `log_interaction`, `get_profile`, `whats_new`, and `build_roadmap`. That historical integration registered **12 tools**. Current source adds `show_lesson` and the two Adam video tools for **15 tools**. Lookup and roadmaps use the **4,876-paper snapshot**; lookup can fall back to OpenAlex, non-Adam lesson cards are written by the host model and validated by `show_lesson`, and `whats_new` fetches arXiv without a key and caches responses for one hour.

The Node entry persists state to `~/.banyan-tree/store.json` (`BANYAN_STORE` overrides the path). Stdio uses learner `local` by default; HTTP stays signed out unless `BANYAN_LOCAL_USER` is explicitly set. The Cloudflare Worker separately implements OAuth 2.1 with GitHub sign-in and uses `OAUTH_KV` storage.

This source merge does not provision KV, configure provider/GitHub secrets, deploy a Worker, or validate the full authenticated workflow in ChatGPT. `server/wrangler.jsonc` still contains a KV namespace placeholder. `build_roadmap` is implemented; only `open_banyan` remains unregistered among the planned view-opening tools. The five fixed sample views remain available through `open_demo_view`. See [backend setup and handoff](docs/developer-handoff.md#research-backend-source-and-deployment-boundary).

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

**Verified on 2026-12-10:** the private custom MCP connection in ChatGPT Work web (Chrome) opened all five sample views from natural language and Cards from explicit skill invocation. The last host check, against the merge through `57feb78`, loaded the six-card UI with diagrams, disabled demo answer/save/quiz controls, working answer reveal and Refresh preserving Cards/Connected. A Chinese request opened the ASCII trace with sample levels, focus and due markers. The subsequent `10777e6` integration passed a remote protocol recheck of all 12 tools and all five demos; its UI hash matches that earlier visual check. No additional native visual check is claimed. See [exact prompts, observations, and reconnection steps](docs/chatgpt-verification.md). The checked Node server was signed out with provider keys unset; this does not validate live research or GitHub OAuth.

The same server also exposes Streamable HTTP:

```sh
NODE_ENV=production PORT=3001 node plugin/tree-of-intelligence/dist/server.cjs --http
```

Use a public HTTPS `/mcp` endpoint, or configure Secure MCP Tunnel for the local stdio/HTTP server. In **Plugins → + → Add custom MCP server**, select the corresponding endpoint or Tunnel connection. Localhost and local stdio packages are not accessible from ChatGPT web. For a shared remote package, replace the stdio entry in `mcp.json` with `type: "streamable-http"` and the actual verified HTTPS `url`; keep the compatibility manifest synchronized. The verified private cloud connection is separate from the local stdio package; keep temporary tunnel URLs out of the package manifests.

The Node listener defaults to `127.0.0.1`; set `HOST` only when required by your hosting environment. The empty workspace and sample-view tool are read-only and need no provider keys. The separate Worker entry owns GitHub OAuth and KV-backed research state; the Node tunnel is not a Worker OAuth deployment. `BANYAN_LOCAL_USER` is for local development, not a public shared identity. Development preview is disabled when `NODE_ENV=production`; the explicit demo MCP tool remains available.

When updating the frontend, rebuild and restart the server, select **Refresh tools** on the existing ChatGPT connection, then test a demo in a new chat. The demo tool uses an HTML-hash resource alias to avoid stale cached UI; the original empty-panel resource stays stable. Both serve the same UI and bridge. See the [cache runbook](docs/chatgpt-verification.md#ui-cache-and-resource-versions) if the live endpoint is current but ChatGPT still shows an old panel.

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
