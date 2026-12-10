# Motion UI demo

Approved scope: improve interactions on `tommy/motion-tree-demo`, based on
`57feb78` plus the supplied Motion patch. Main and backend contracts remain unchanged.

- Animate tree expansion/collapse and sequential SVG branch drawing.
- Add directional card changes, answer/plain-language reveals and step reveals.
- Animate progress changes, reordered rows, roadmap stages and paper rows.
- Fade workspace states and reveal errors and paper detail panels.
- Keep the existing Canvas renderer. Respect reduced motion and disable input on exiting content.
- Remove the card height mask so long lessons and answers remain reachable.

Acceptance: rapid navigation and toggles settle correctly; refreshed content retains
state when its identity is unchanged; animations do not duplicate tool calls;
long cards, narrow layouts and reduced motion work through the local MCP iframe.
Validate with build/typechecks, existing checks and targeted browser tests.

Preview: `PORT=3003 npm run dev`; use `/?fixture=cards`, `path`, `roadmap`, `trace`
or `tree` for sample research views. This is local fixture verification, not ChatGPT acceptance.

Verified locally on 2026-12-10: build and web/server typechecks, skill-map check,
10 server tests, and 16 browser scenarios (14-case run plus focused refresh/path
checks). Desktop and 360px screenshots were inspected. Same-lesson refresh
preserves the selected card and revealed answer without duplicate telemetry;
path refresh reaches the updated meter and settles reordered rows. The preview
runs on port 3003. Generated widget HTML was rebuilt from sources.
