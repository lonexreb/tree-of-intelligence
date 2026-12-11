# Developer handoff: continue inside the MCP plugin

## Latest: trace visibility and approved citation pilot

PR #16 fixes clipped titles and root selection on top of the active workbench/Adam PR #15. The follow-up `codex/citation-occurrence-pilot` branch implements the approved three-source full-text extraction pilot, occurrence-based strongest-path traversal, evidence UI and explicit corpus/missing-evidence stops. Read [the approved plan](citation-trace-plan.md) and [pilot reproduction](../data/citation-pilot/README.md) before relying on the historical global-citation behavior described below. Most papers lack full-text counts and now produce an honest seed-only trace. The actual snapshot still has 4,876 works; do not report the target 5,000 as imported. No merge, installation or deployment is implied.

The **local development template is complete**. It provides a runnable MCP server, an installable local plugin, one host-connected React shell and the teammate's five research view routes. `open_demo_view` exposes those views through MCP using labeled fixtures, with an `open-research-view` skill for explicit or natural-language invocation. **All five demo views and explicit skill invocation were verified in ChatGPT Work web (Chrome)** on 2026-12-10. After merging main through `57feb78`, a fresh check also verified the updated six-card UI, disabled demo controls, answer reveal, Cards Refresh and ASCII trace with sample learner markers. See [exact prompts, observations, and reconnection](chatgpt-verification.md). Main adds research-tool, learner-state and Worker OAuth source; those live workflows require separate configuration and acceptance.

This is an implementation handoff, not a new proposal or approval gate. The team will coordinate hackathon tasks directly.

## Get the integrated code

### Adam lesson pilot follow-up

`codex/workbench-three-variants` integrates the Adam feature from `codex/adam-video-lesson` into its Compact, Studio and Focus workbench layouts with a curated Adam v9 full-paper reading, six cards, interactive original example, and HeyGen video status/player. Start at [the approved scope and current acceptance record](adam-video-plan.md). This is a one-paper pilot; it does not implement arbitrary PDF ingestion. Source is `server/src/adam_lesson.ts`, UI is `web/src/LessonReading.tsx`, provider lifecycle is `server/src/lesson_video.ts`, and operator imports use [server/scripts/README.md](../server/scripts/README.md). Current source registers 15 tools and preserves all five demos. Historical acceptance numbers below describe the earlier integration.

The integration from **`tommy-frontend`**, [PR #10](https://github.com/lonexreb/tree-of-intelligence/pull/10), is merged into **`main`** (`4a1b7fb`). Use the team's normal main-based workflow and preserve uncommitted changes when updating your checkout.

The current demo-view delivery branch is **`codex/mcp-demo-views`**, incorporating main through `10777e6`. Real ChatGPT visual acceptance was recorded for the earlier `57feb78` integration; the final remote protocol recheck confirmed all 12 tools, all five demos and the same UI hash. This task leaves `main` unchanged and delivers its changes for review.

From the repository root, with Node 24+:

```sh
npm run setup
npm run dev
```

- `http://127.0.0.1:3001/`: empty workspace through the real MCP test host.
- `http://127.0.0.1:3001/?fixture=trace`: the teammate's ASCII animation.
- Other fixture values: `cards`, `roadmap`, `path`, `tree`.
- The fixture banner identifies sample data. Legacy fixture-preview actions call real MCP handlers and depend on their provider/auth configuration. Marked `open_demo_view` payloads disable backend-dependent actions even when handlers exist.
- `npm run dev` builds once. Stop and restart it after editing source; it is not a hot-reload server. If port 3001 is occupied, stop your existing preview or use `PORT=3003 npm run dev` and open that port.
- Do not open `web/dist/index.html` directly to test host interactions: it needs an MCP host.

## What exists and what remains

| Area | Current status |
| --- | --- |
| MCP transport | Working local stdio and stateless Streamable HTTP POST `/mcp` |
| Shell/demo tools | `open_research_panel({})`, `get_workspace({})`, and `open_demo_view({view})` |
| Research/profile tools | Nine handlers: `search_papers`, `trace_lineage`, `get_micro_lesson`, `save_to_path`, `get_study_path`, `log_interaction`, `get_profile`, `whats_new`, and `build_roadmap`; 12 total including shell/demo tools |
| UI resources | Stable `PANEL_URI` for the empty entrypoint; `open_demo_view` uses a `/demo-<12-character HTML hash>` alias serving the same self-contained HTML |
| Conversation entrypoint | `thread` metadata registered; actual layout is host-controlled |
| Plugin package | Source/server v0.2.0; preserves main's research-oriented metadata and default prompt, with demo support alongside it |
| Private cloud plugin | Existing connection updated in place to v1.1.0 with Open Research View; one skill and one existing app |
| Research UI | Trace animation, cards, roadmap, path skill map and tree search/list integrated |
| Whole-tree layout | Full labeled snapshot tree is still pending |
| Remaining tools | `open_banyan` is not registered; `build_roadmap` is implemented |
| Data | The `Papers` adapter uses 4,876 distinct snapshot works and OpenAlex; report the exact count rather than 5,000 |
| Auth/storage | Worker source implements OAuth 2.1/GitHub and KV storage; KV provisioning, secrets, deployment and authenticated acceptance are unverified |
| Skills | `open-research-view` is installed and verified in the cloud plugin; local source packages all three skills, including Bruno and the MIT-licensed Socratic tutor |
| ChatGPT acceptance | Through the `57feb78` integration: all five demos, explicit skill invocation, six-card/diagram UI, disabled demo controls, reveal/Refresh and ASCII learner markers; `10777e6` remote protocol check passed with the same UI hash; no new visual check claimed |

The final `10777e6` integration passed build/typechecks/skill-map checks, **12 server tests** and **24 browser tests**, plus Worker `wrangler deploy --dry-run` without deployment. Protocol tests isolate `BANYAN_STORE` for both transports. The remote SDK check confirmed 12 tools, all five demo payloads, signed-out profile behavior and the unchanged previously inspected UI hash. The upstream renderer retains `@ts-nocheck`.

## Research backend source and deployment boundary

The source implementations from main through `10777e6` are:

| Tool | Behavior in source | Configuration/access |
| --- | --- | --- |
| `search_papers` | Snapshot/OpenAlex lookup; returns paper data | Signed-out access supported; external lookups depend on OpenAlex |
| `trace_lineage` | Traverses references and returns `view: "trace"`; can attach learner levels | Signed-out access supported; optional authenticated learner context |
| `get_micro_lesson` | Generates/caches Bruno cards and returns `view: "cards"` | New lessons require `OPENAI_API_KEY`; optional `OPENAI_MODEL` |
| `save_to_path` | Saves papers and evidence-based level checks with `attemptId` retry protection | Requires an authenticated learner |
| `get_study_path` | Returns `view: "path"` with stored progress and review information | Requires an authenticated learner |
| `log_interaction` | Records card/check usage; app-only tool | Requires an authenticated learner |
| `get_profile` | Returns the learner's stable id | Requires an authenticated learner |
| `whats_new` | Up to five recent arXiv papers for chosen/learner/default branches; cached for one hour | Signed-out access supported; no arXiv API key |
| `build_roadmap` | Selects ordered stages from snapshot branches and returns `view: "roadmap"` | Signed-out access supported; no provider key needed for snapshot selection |

`server/src/worker.ts` supplies the HTTP/OAuth entry, GitHub authorization flow, token validation and protected-resource metadata. Its `OAUTH_KV` binding stores OAuth data, paper/lesson caches, paths and learner profiles. `server/wrangler.jsonc` still has `REPLACE_WITH_KV_ID`; this merge does not provision the namespace or deploy the Worker. Configure the actual KV binding, GitHub OAuth client/callback, and provider secrets through the intended deployment workflow. Secret names are `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `OPENAI_API_KEY` and optional `OPENALEX_API_KEY`; `PUBLIC_ORIGIN` and `OPENAI_MODEL` are optional settings. Never place secret values in this repository.

The Node entry now injects a file store at `~/.banyan-tree/store.json`; override it with `BANYAN_STORE`. Stdio uses learner id `local` unless `BANYAN_LOCAL_USER` overrides it. HTTP has no learner unless that variable is explicitly set. The low-level `createServer()` helper still has an in-memory fallback, but that is not the normal Node entry's persistence behavior.

For a public demo tunnel, use a fresh dedicated `BANYAN_STORE` file as well as unsetting `OPENAI_API_KEY`, `OPENALEX_API_KEY` and `BANYAN_LOCAL_USER`. Signed-out HTTP still reads its configured store, so it must not reuse a developer's existing personal lesson/cache file. The [tested runbook](chatgpt-verification.md#reconnect-or-reproduce) shows the isolated launch. The temporary tunnel and Worker dry run do not establish GitHub OAuth, durable KV state or live provider acceptance. `open_banyan` remains unimplemented; `build_roadmap` now has a real snapshot-backed handler.

## Open and switch demo views

Use natural language such as **Show the ASCII knowledge tree demo**, **Switch to cards**, **Show the sample roadmap**, **Show the sample study progress**, or **Open the paper browser demo**. Their respective `open_demo_view` arguments are `trace`, `cards`, `roadmap`, `path`, and `tree`. The empty workspace stays available through the unchanged `open_research_panel({})` entrypoint.

The same tool powers the panel's view buttons. Results carry the existing research payload plus `demo: {source: "bundled-fixture", label: "Demo · sample data, not live research"}`. The shell displays this marker. Refresh repeats the selected demo call; it does not change a global workspace or mix views between users. These samples cannot substitute for arbitrary paper analysis, personal progress, live search, or saved state. Backend-dependent demo controls remain disabled even with the real handlers registered, while card navigation and answer reveal remain available.

The demo tool references a versioned alias of the shared UI resource: `${PANEL_URI}/demo-<first12 SHA256(WIDGET_HTML)>`. Both aliases serve the same HTML and use the same bridge; the canonical entrypoint stays unchanged. ChatGPT caches UI by resource URI, so rebuilding, restarting, refreshing tools and starting a new chat are needed to load a changed demo UI. See the [cache runbook](chatgpt-verification.md#ui-cache-and-resource-versions).

For a direct skill invocation, select **Open Research View** in a host that exposes the installed skill, or say **Use the open-research-view skill to show cards.** That exact request was verified in a fresh ChatGPT Work conversation. The skill maps intent to the same tool, without starting a Socratic session. Installing the source package includes all three skills; connecting an MCP URL alone only exposes tools. The existing private cloud plugin was separately updated with the view-opening skill only, preserving its app connection. See [host verification](chatgpt-verification.md) for the update steps and observed execution.

## Where your code goes

| Change | Source location |
| --- | --- |
| Research backend / register tools | `server/src/app.ts`; implementations in `papers.ts`, `lineage.ts`, `cards.ts`, `paths.ts` |
| arXiv updates / local persistence | `server/src/arxiv.ts`, `server/src/node_store.ts` |
| Worker OAuth / deployment config | `server/src/worker.ts`, `server/wrangler.jsonc` |
| Initial workspace data | `server/src/workspace.ts` |
| View routing and trace interaction | `web/src/ResearchContent.tsx` |
| Cards, roadmap, path, tree search UI | `web/src/views.tsx` |
| ASCII animation | `web/src/ascii/BanyanAscii.ts` |
| Shared TypeScript result types | `shared/types.ts` |
| Runtime validation of UI results | `web/src/payload.ts` |
| Snapshot import and compact data | `data/scripts/build_snapshot.ts`, `data/snapshot.json` |
| Plugin manifests | `plugin/tree-of-intelligence/plugin.json`, `mcp.json`, and compatibility files |
| Tutor skill source | `plugin/skills/socratic-tutor/` |
| View-opening skill source | `plugin/skills/open-research-view/` |

`main.tsx` and `bridge.ts` already establish one host connection. Reuse it. Do not add another MCP App instance inside a research view or replace the integrated app with the old standalone prototype.

## Add a research tool without changing the shell

1. Reuse the implemented provider/snapshot and learner modules for existing tools; implement remaining tools alongside them. Keep the existing empty entrypoint and explicitly labeled demo tool working. Do not replace a demo fixture with private data or register mock handlers under real research-tool names.
2. Register the tool in `server/src/app.ts` with its input schema, accurate description and read/write annotations. Render tools also need `_meta.ui.resourceUri` pointing to the existing `PANEL_URI`. Data-only tools do not need UI metadata.
3. Return the existing `WidgetPayload` form in `structuredContent`, plus a useful text result in `content`. For example, after computing a real `Lineage`, a trace result uses `{ view: "trace", lineage }`. Do not wrap it in `{ schemaVersion, data: ... }`; that envelope belongs to the separate empty workspace state.
4. From the UI, call `await bridge.call("trace_lineage", { paper: query })`. This reroutes a valid render result and returns structured data for data-only results. The existing view components already receive this caller. Raw `app.callServerTool` returns the response but does not automatically switch views.
5. Keep `shared/types.ts` and `web/src/payload.ts` aligned if you extend the payload, then update fixtures and relevant checks. The old contract excerpt in the product reference is not a replacement for these files.

Current view calls include `trace_lineage`, `get_micro_lesson`, `search_papers`, and `save_to_path`, and the tutor uses study-path and learner features. Confirm actual schemas in `server/src/app.ts` and callers in `ResearchContent.tsx` / `views.tsx`; historical product-reference contracts are not a replacement for the implementation. In particular, `save_to_path` requires `attemptId`. The tutor's concept-to-roadmap route can now use `build_roadmap({goal, branches?, learnerContext?})`.

If you want the entrypoint itself to return research content, change `getWorkspace()`'s return annotation from `WorkspacePayload` to `PanelPayload`, return a supported research shape, and update the server's empty-workspace text and protocol tests. It is also valid to leave the entrypoint empty and open research through separate render tools.

The compact snapshot rows are **not** full `Paper` objects: use the existing server-side `Papers` adapter for fields such as `url` and `inSnapshot`, and its lookup/cache behavior when resolving lineage references. A reference ID outside the snapshot is not a complete paper and must not be fabricated.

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
5. After changing tools or UI, rebuild and restart/deploy the server, select **Refresh tools** for the existing ChatGPT connection, and test in a new conversation. `open_demo_view` automatically uses a new resource alias when its built HTML changes. The canonical empty entrypoint remains stable; refreshing it alone may retain cached UI.

Public directory submission is a separate step; it is not required to continue local development. Authenticated write handlers and the Worker authorization flow now exist in source, but permanent hosting, KV/secrets provisioning and production acceptance are not established by the demo tests. The cloud custom MCP registration connects the server; it does not upload the local package's skills. Install or update skills through the plugin's supported package workflow, keeping the existing connection and identity intact.

Official references: [Plugin packaging](https://developers.openai.com/plugins/build/plugins), [Connect and test in ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt). Exact local interfaces: [MCP contract](mcp-contract.md).
