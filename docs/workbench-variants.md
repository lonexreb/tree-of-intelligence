# Three compact workbench layouts

Approved direction: implement three functioning application layouts around the
five existing research views. This is a reversible design exploration on
`codex/workbench-three-variants`, isolated from the video-lesson worktree.

## Design plan

Shared principles: one host connection; stable content while switching layouts;
compact chrome; fixed navigation and local content scrolling; actual payload
context rather than invented activity; explicit sample markers. Keep the ASCII
tree, Motion interactions and existing disabled demo controls.

- Compact: narrow command bar, horizontal four-view navigation, edge-aligned
  content and optional right details drawer.
- Studio: left four-view research rail, central stage and a context inspector.
- Focus: reduced chrome, centered reading area, bottom four-view dock and details sheet.

All three use the Trace tree's ASCII/code visual language: IBM Plex Mono for
interface and content, near-black #111214 workspace, #191c1a raised surface,
#e8e6e3 text, #969c93 secondary text, #3a443b rules, amber #e8c27a and leaf green
#8ee07f accents. Use text glyphs and tree connectors instead of pictorial icons;
compact, square-edged panels and consistent spacing. No marketing header,
external assets, invented activity or alternative light-card skin.

User correction: remove the standalone Papers navigation. Search belongs at the
top of every layout; results form a temporary workspace panel with a return action.
Keep the underlying tree payload/tool contract for compatibility, but present four
primary destinations (Trace, Cards, Roadmap, Path). Demo search/write restrictions
remain explicit; global search uses the real search_papers tool, never a fixture
masquerading as a successful search.

## Acceptance

All three layouts expose the same four primary views plus top-level paper search and retain sample/disabled
semantics. Changing layout retains the current card and does not create another
MCP connection or tool request. Refresh and error recovery remain functional.
Details open/close with keyboard support. Validate desktop and 360px layouts,
no document overflow, local scrolling, reduced motion, and existing regressions.
Local preview links select a layout and open the existing trace sample; no host
installation, main merge or deployment is included in this request.

## Delivery verification

- Build, web/server typechecks and web shape/skill-map check pass.
- 11 server tests pass, including both MCP transports and all five legacy demo payloads.
- 45 browser cases covered successfully: final full run had 44 passes and one
  live-search focus failure; after correcting focus to run after React commits,
  all six affected search cases passed. No unresolved browser failures.
- Visually inspected all four primary views, three desktop layouts, and 360px
  Cards. Trace keeps its original canvas and internal scrolling.
- Actual local MCP search (without mocking) returns 10 snapshot matches for
  `attention` after leaving demo mode. External provider search and ChatGPT-host
  installation are not claimed as verified.
- Sample search stays disabled, with an explicit placeholder/tooltip and a
  Use live search action that switches to the real workspace and focuses search.

Preview on port 3005: `?layout=compact&demo=trace`,
`?layout=studio&demo=trace`, `?layout=focus&demo=cards`.
The in-widget layout selector preserves the current card/answer; comparison
links reload the local preview. Main and the teammate's video worktree are unchanged.
