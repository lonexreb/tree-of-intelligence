# Motion across the five research views

Scope: `tommy/motion-tree-demo`, originally based on the requested `57feb78` commit,
now integrated with main through `c3d9b0f` for PR #13.
Use the existing trace, cards, roadmap, path and paper-browser views. The
standalone Tree demo component and its shell controls are removed. The existing
backend payload contracts are preserved, including main's host-model teaching flow.

- Trace: Motion drives the existing Canvas renderer's finite timeline. The
  leading glow interpolates between ASCII cells; resize retains playback progress.
  Reduced-motion changes finish the trace immediately and stop playback.
- Cards: directional transitions, plain-language/answer reveals and derivation
  steps; long content stays reachable. Same-lesson refresh retains selection.
- Roadmap: stagger stage/paper entry and animate positional changes.
- Path: Motion values fill the existing character meters and overall percentage,
  with row movement and temporary highlighting when levels change.
- Papers: animate result entry, exit and reordering while retaining results during
  loading. Exiting controls are inert; older responses cannot overwrite a newer
  query. Search button and Enter call the tool without native form submission,
  which is blocked in the host's sandbox.

All view transitions retain one host bridge. Reduced motion removes spatial
movement and stagger delays. The existing Canvas renderer and ASCII visual
language are retained.

## Local preview

Run `PORT=3003 npm run dev`, then open `/?fixture=trace`. The development host has
links to all five existing sample views. These links are outside the installed
widget; the canonical empty workspace and tool contracts stay unchanged.

## Validation (2026-12-10)

Build, web/server typechecks, skill-map check and 10 server tests passed. The 17
browser scenarios passed across the base run and focused search/Canvas checks.
Coverage includes all five views, removal of the standalone demo, card navigation
and telemetry, long content at 360px, same-lesson refresh, progress updates,
search ordering/input isolation/reduced motion, and Canvas resize/reduced-motion
lifecycle. Search tests mock transport responses; they are not provider acceptance.
Desktop views and the 360px card layout were visually inspected. This establishes
local preview/MCP-host behavior, not ChatGPT host acceptance.

## Main integration before merge

Integrated `origin/main` at `c3d9b0f`, retaining demo markers/disabled backend
controls, panel-local Refresh behavior, and the host-model `teach()`/`show_lesson`
flow. The merged build/typechecks/skill-map check, 11 server tests and all 33
browser tests passed. Browser checks used an isolated learner store with provider
keys and learner override unset; added coverage verifies host teaching, no-host
brief fallback, and disabled teaching in demo mode. The UI redesign is deferred
to the teammate; this merge delivers the existing five-view Motion work.
