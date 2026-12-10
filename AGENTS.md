# Tree of Intelligence — current coding instructions

## Start here
- Read `docs/developer-handoff.md`, then `README.md` and `docs/mcp-contract.md`.
- PR #10 is merged into `main` (`4a1b7fb`), including the integrated plugin. Inspect the current branch and working tree before editing; preserve concurrent work.
- The template is implemented and tested. ChatGPT Work web in Chrome opened the real side panel and completed Refresh on 2026-12-10; see `docs/chatgpt-verification.md`. Research backend tools remain pending. Do not rebuild the shell or infer that fixture previews prove live research works.

## Ownership and authorized scope
- Tommy owns plugin packaging, the MCP transport/resource bootstrap, host bridge and shell.
- The teammate owns the ASCII renderer, all five research views, data ingestion and research backend features.
- Ownership follows people and components, not the coding assistant's name. Either assistant may work in its user's authorized lane; do not block teammate backend work because an old document says "Codex only".
- Coordinate shared interface changes, but do not require a new proposal or Issue for routine work already authorized. The team retired the early planning Issues for this hackathon.
- Deliver changes through the existing branch/PR workflow. Merge, deployment, publication and submission need user authorization.

## Preserve the integration
- `server/src/app.ts`: register research tools alongside `open_research_panel` and `get_workspace`.
- Keep the entrypoint's `{}` input and `ui://tree-of-intelligence/research-panel` resource stable. The existing entrypoint is `thread`; sidebar/global is not implemented.
- `server/src/workspace.ts` currently returns `WorkspacePayload` with `view: "empty"`. Research tools return the existing `WidgetPayload` shapes. If changing the initial state, also update this return type and the model-readable server text.
- `web/src/main.tsx` owns one host connection. Use `bridge.call(name, args)` for research actions; it routes render results and returns data-only results. Do not add another App instance or call connect in a view.
- Extend `web/src/ResearchContent.tsx`, `web/src/views.tsx` and `web/src/ascii/BanyanAscii.ts`; retain the teammate's renderer rather than recreating it.
- For payload changes, update `shared/types.ts`, `web/src/payload.ts`, relevant fixtures and tests together. Do not wrap research payloads in the empty workspace's `data` property.
- The installable package root is `plugin/tree-of-intelligence/`. Skill source is `plugin/skills/`; the build copies skills and licenses into the package.
- `server/src/widget_html.ts`, `web/dist/`, package `dist/` and package `skills/` are generated; edit their sources and rebuild.

## Run and verify
- From the repo root: `npm run setup`, `npm run dev`; preview `http://127.0.0.1:3001/?fixture=trace`.
- `npm test` builds, typechecks, runs skill-map/protocol checks and browser tests. Set `CHROME_PATH` when Chrome is elsewhere.
- The dev command builds once; restart it after source edits. For an installed plugin, rebuild, keep both manifest versions synchronized, reinstall and open a new host conversation.
- Keep fixture previews labeled as samples. Current snapshot: 192 unique works; do not claim the 5,000-work import is complete.
- Keep provider calls and secrets server-side. Never commit keys, fabricate citations or report unverified host behavior as tested.
- Preserve `PRIOR_WORK.md` and the Socratic tutor's MIT license.

## Historical context
- `docs/product-reference.md` and `CLAUDE_CODE_CHANGES.md` preserve the earlier product design. They are not current lane restrictions, implementation status or mandatory task checklists.

## Research backend decisions (Shubhankar, 2026-12-10)
- **Teaching:** cards follow `plugin/skills/bruno-micro-lesson/SKILL.md`. `MicroCard` now carries `plain`, `diagram`, `caption` and `question` (see `shared/types.ts`); `web/src/payload.ts` validates the same shape.
- **Tutoring:** the Jane Street `socratic-tutor` skill runs the loop; only check questions move levels, and a raise needs ≥2 checks (enforced in `save_to_path`).
- **Adaptive learning:** each signed-in user gets a `LearnerProfile` (misconceptions, check results, card usage). ChatGPT apps cannot read ChatGPT memory, so render tools take an optional `learnerContext` (≤300 chars) that ChatGPT fills from what it knows. The widget reports card events through an app-only `log_interaction` tool.
- **Banyan shows progress:** a `trace` result may include `levels` (`TraceLevels`); nodes glow by level, the focus node pulses, due nodes are marked.
- **Auth:** OAuth 2.1 with GitHub login. Search, trace and cards work signed out (`noauth` + `oauth2`); paths, profile and `log_interaction` need sign-in and return the `mcp/www_authenticate` error otherwise.
- Plan: `docs/research-backend-plan.md`.
