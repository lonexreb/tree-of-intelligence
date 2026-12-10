# Tree of Intelligence — current coding instructions

## Start here
- Read `docs/developer-handoff.md`, then `README.md` and `docs/mcp-contract.md`. Current delivery branch `codex/mcp-demo-views` incorporates main through `10777e6`; this task does not change main.
- PR #10 is merged into `main` (`4a1b7fb`), including the integrated plugin. Inspect the current branch and working tree before editing; preserve concurrent work.
- The template is implemented and tested. ChatGPT Work web in Chrome displayed all five demo views and accepted explicit skill invocation on 2026-12-10. After merging main through `57feb78`, the latest alias passed fresh six-card/diagram, disabled demo control, answer-reveal, Cards Refresh and ASCII learner-marker checks; see `docs/chatgpt-verification.md`. Research/profile and Worker OAuth source now exists; deployment and live acceptance are separate. Do not rebuild the shell or infer that sample views prove live research works.

## Ownership and authorized scope
- Tommy owns plugin packaging, the MCP transport/resource bootstrap, host bridge and shell.
- The teammate owns the ASCII renderer, all five research views, data ingestion and research backend features.
- Ownership follows people and components, not the coding assistant's name. Either assistant may work in its user's authorized lane; do not block teammate backend work because an old document says "Codex only".
- Coordinate shared interface changes, but do not require a new proposal or Issue for routine work already authorized. The team retired the early planning Issues for this hackathon.
- Deliver changes through the existing branch/PR workflow. Merge, deployment, publication and submission need user authorization.

## Preserve the integration
- `server/src/app.ts`: register research tools alongside `open_research_panel`, `get_workspace`, and the explicit `open_demo_view` tool. Demo fixtures must not masquerade as real research-tool results.
- Existing real handlers are `search_papers`, `trace_lineage`, `get_micro_lesson`, `save_to_path`, `get_study_path`, `log_interaction`, `get_profile`, `whats_new`, and `build_roadmap`; reuse them. The integrated server has 12 tools including shell/demo tools. Only `open_banyan` remains unimplemented among planned view tools. Demo controls must stay disabled for backend operations even when these real tools exist.
- Keep the entrypoint's `{}` input and `ui://tree-of-intelligence/research-panel` resource stable. The existing entrypoint is `thread`; sidebar/global is not implemented.
- `open_demo_view` and `trace_lineage` use versioned `/demo-<hash>` and `/trace-<hash>` resource aliases because ChatGPT caches by URI. The hash is the first 12 hex digits of SHA-256 over `WIDGET_HTML`. All resources serve the same HTML, CSP, display metadata and bridge. After UI changes, rebuild/restart, Refresh tools in ChatGPT, and test a live trace in a new chat; preserve the canonical resource and existing connection.
- The final demo alias was verified in a fresh ChatGPT Work chat: explicit skill invocation loaded Cards with Save disabled, working Next, and Refresh preserving Cards/Connected. This remains sample-data acceptance, not live research acceptance.
- `server/src/workspace.ts` returns the saved Attention graph as `WidgetPayload` with `view: "trace"`. The main panel has one tree with a paper input. Named-paper requests use `trace_lineage`; preserve the selected paper when refreshing.
- `web/src/main.tsx` owns one host connection. Use `bridge.call(name, args)` for research actions; it routes render results and returns data-only results. Do not add another App instance or call connect in a view.
- Extend `web/src/ResearchContent.tsx`, `web/src/views.tsx` and `web/src/ascii/BanyanAscii.ts`; retain the teammate's renderer rather than recreating it.
- For payload changes, update `shared/types.ts`, `web/src/payload.ts`, relevant fixtures and tests together. Do not wrap research payloads in the empty workspace's `data` property.
- `open_demo_view({view})` opens `trace`, `cards`, `roadmap`, `path`, or `tree` with a validated `demo` marker. The shell labels samples and repeats the selected demo on Refresh; keep that selection panel-local because the HTTP server is stateless. The ASCII animation is `trace`; `tree` is the search/list shell.
- The installable package root is `plugin/tree-of-intelligence/`. Skill source is `plugin/skills/`; the build copies skills and licenses into the package.
- `plugin/skills/open-research-view/` opens the live trace or the starter panel. Explicit fixed samples still use the demo tool. Preserve the Bruno and Socratic skills. Connecting an MCP URL alone does not install skills.
- Local source package v0.3.0 includes all three skills. The existing private cloud plugin v1.1.0 still runs the previous sample UI and skill.
- `server/src/widget_html.ts`, `web/dist/`, package `dist/` and package `skills/` are generated; edit their sources and rebuild.

## Run and verify
- From the repo root: `npm run setup`, `npm run dev`; the local test host at `http://127.0.0.1:3001/` calls the starter tree tool over HTTP. Inspect tool discovery, structured result and resource before testing the installed host.
- The final `10777e6` integration passed build/typechecks/skill-map checks, 12 server tests and 24 browser tests, with isolated protocol-test stores. Worker dry run passed without deployment. Remote SDK checks confirmed 12 tools, all five demos, signed-out profile behavior and the previously inspected UI hash. Set `CHROME_PATH` when Chrome is elsewhere.
- The dev command builds once; restart it after source edits. For an installed plugin, rebuild, keep both manifest versions synchronized, reinstall and open a new host conversation.
- Keep fixture previews and MCP demo results labeled as samples. Real handlers use the `Papers` adapter, provider configuration and learner store; the demo tool remains fixed fixtures in production mode. Current snapshot: 4,876 distinct works, wired into lookup and roadmaps; report the exact count, not 5,000.
- `node server/scripts/warm-lineages.ts` refreshes the three bundled traces after updating the snapshot. Other traces use a seven-day cache keyed by canonical paper ID, trace depth and snapshot. Learner levels are computed per request.
- Worker source implements OAuth 2.1/GitHub and KV-backed state, but KV/secrets provisioning, deployment and authenticated live acceptance are not established by demo tests. Node entry uses `~/.banyan-tree/store.json` (`BANYAN_STORE` override); stdio defaults to learner `local`, HTTP is signed out without `BANYAN_LOCAL_USER`. Public demo tunnels must use a fresh dedicated store file and unset provider keys/learner override; signed-out HTTP still reads its store.
- Keep provider calls and secrets server-side. Never commit keys, fabricate citations or report unverified host behavior as tested.
- Preserve `PRIOR_WORK.md` and the Socratic tutor's MIT license.

## Historical context
- `docs/product-reference.md` and `CLAUDE_CODE_CHANGES.md` preserve the earlier product design. They are not current lane restrictions, implementation status or mandatory task checklists.

## Research backend decisions (2026-12-10)
- **Teaching:** cards follow `plugin/skills/bruno-micro-lesson/SKILL.md`. `MicroCard` now carries `plain`, `diagram`, `caption` and `question` (see `shared/types.ts`); `web/src/payload.ts` validates the same shape.
- **Tutoring:** the Jane Street `socratic-tutor` skill runs the loop; only check questions move levels, and a raise needs ≥2 checks (enforced in `save_to_path`).
- **Adaptive learning:** each signed-in user gets a `LearnerProfile` (misconceptions, check results, card usage). ChatGPT apps cannot read ChatGPT memory, so render tools take an optional `learnerContext` (≤300 chars) that ChatGPT fills from what it knows. The widget reports card events through an app-only `log_interaction` tool.
- **Banyan shows progress:** a `trace` result may include `levels` (`TraceLevels`); nodes glow by level, the focus node pulses, due nodes are marked.
- **Auth:** OAuth 2.1 with GitHub login. Search, trace and cards work signed out (`noauth` + `oauth2`); paths, profile and `log_interaction` need sign-in and return the `mcp/www_authenticate` error otherwise.
- Plan: `docs/research-backend-plan.md`.
