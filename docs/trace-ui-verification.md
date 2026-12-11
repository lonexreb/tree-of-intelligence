# Trace paper visibility — 2026-12-10

The fix is based on `d81eae6` from the active workbench/Adam PR #15. The earlier local checkout, `codex/adam-video-lesson`, is superseded; this fix preserves the newer Compact, Studio and Focus layouts.

## Observed problem

Computer inspection of the existing MCP side panel showed the title of “Critique of the Free Volume Theory of the Liquid State” extending beyond the canvas's right edge. After animation, ancestor labels contained only years. The selected-paper dialog occupied the bottom of the graph, where historical roots appear.

## Change

- Keep abbreviated titles on every main-path node after animation, with measured text bounds and non-overlapping hit targets, including dense/same-year roots.
- Use the actual panel width instead of a 560px minimum; reserve enough vertical space for long main paths and keep labels inside the canvas.
- Highlight the selected node immediately. Explicit selection completes an in-progress animation so the chosen historical paper is visible without waiting.
- Show full titles and source/teaching/save actions in a pinned top selection panel. A readable, keyboard-operable list contains every returned paper, including side references, and highlights the same selection. Selecting a paper scrolls only this list to its row.
- State the current global-citation ranking basis and partial-trace stop reason. The visual axis uses the requested 1760 floor; it does not imply that real data reaches that year.

## Verification

- `npm test`: build, both TypeScript checks, web shape/skill checks, 32 server tests and all 67 browser tests passed on the integrated branch.
- New regressions cover 360px/900px panels, full selected titles/source links, pinned selection bounds, keyboard selection, all returned papers, and 18 densely packed historical roots. Canvas labels and click targets stay inside the rendering surface and do not overlap; selecting the lowest root changes its highlight.
- Existing browser checks cover all three workbench layouts, reduced motion, resize during animation, demo restrictions, the single host bridge and the Adam reading/video flow.
- Computer inspection of the isolated local preview confirmed the selected Bayes sample root's full title, pinned actions, visible bottom-node highlight, and corresponding paper-list selection. Selection persisted through Compact → Studio → Focus. The preview is explicitly sample data, not proof of historical citation evidence.
- Preview server: localhost port 3013, separate temporary learner store, no provider keys or learner override. Main, installed plugin registration and remote deployment were not changed. The existing MCP panel was inspected before the fix; post-fix acceptance is local preview only.

The exact within-paper occurrence ranking and a 5,000-paper AI/mathematics corpus are separate unimplemented work. See [proposal v1](citation-trace-plan.md) for the verified corpus audit, evidence dependencies, traversal design and acceptance criteria.
