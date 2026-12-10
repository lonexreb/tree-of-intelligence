> **Historical reference — superseded by PR #10 integration.** Read [the current coding instructions](AGENTS.md) and [developer handoff](docs/developer-handoff.md) first. The original agent-based lanes, scaffold steps and stop-at-each-step checklist below are not active requirements. The teammate may implement the research backend with any coding assistant. Preserve the integrated shell, shared types and package paths documented in the handoff.

# Paste into Claude Code — changes for the Banyan Tree ChatGPT plugin

We are building **one thing: a ChatGPT plugin** (Built for ChatGPT Hackathon, submissions due **4:00 PM PT today**).
Everything below runs **inside ChatGPT** (an MCP App widget in the chat, the sidebar and the side panel). No standalone website, no video rendering, no other clients. If a task doesn't make the plugin better inside ChatGPT, skip it.

Your lane is unchanged: **`web/` + `data/`** (CLAUDE.md). Codex owns `server/` + `plugin/`. AGENTS.md is the source of truth; read it again, because it changed.

---

## 0. Files that are new or changed in the repo (from `banyan-plugin-starter.zip`)

| Path | Status | Owner |
|---|---|---|
| `AGENTS.md` | changed: Socratic tutor (§10.1), skill levels in types (§5), builder-guide rules (1-min video, rubric wording, `attemptId`) | shared |
| `CLAUDE.md` | changed: `path` view = skill map | you |
| `plugin/skills/socratic-tutor/SKILL.md` + `LICENSE.md` | new: Jane Street's MIT skill + our adaptation section | Codex packages it; don't edit |
| `web/prototype/banyan-ascii.html` | new: **working reference implementation** of the ASCII tree + trace animation from the promo video | you: port it (§2) |

If you already started from the old AGENTS.md or CLAUDE.md: re-read both, then update `shared/types.ts` to match AGENTS.md §5 (the `SkillLevel`, `LevelCheck`, `PathItem.level/checks/due` and `StudyPath.targetLevel/overall` fields). Tell the human in one line that Codex must pull the same types.

---

## 1. Change A — Socratic tutor → the side panel skill map

The tutor runs in ChatGPT's conversation ("quiz me", "teach me"). Your job is only the UI it drives:

- `path` view = the tutor's skill map. Exact format and rules are in CLAUDE.md (§Views → Skill map): `█░` bars at 2 cells per level, level labels 0–5, `* independent` at ≥4, `<- current focus` on the lowest unfinished item, `⟳ due` items sorted first, a header `overall: ██████░░░░ 58%`.
- When a level changes (new `get_study_path` result), animate that bar filling (≤400 ms) and glow the row amber once. Under reduced motion, no animation.
- The row button **Quiz me** sends a follow-up message into the chat: "Quiz me on <title>". Use the MCP Apps `ui/message` follow-up (feature-detect; ChatGPT alias `window.openai.sendFollowUpMessage`). Clicking a row title calls `trace_lineage`.
- Add fixture `web/fixtures/path_skillmap.json` with 5 items at mixed levels, one item due, and `targetLevel: 4`.

---

## 2. Change B — the ASCII tree animation, exactly like the promo video, inside the ChatGPT widget

`web/prototype/banyan-ascii.html` already reproduces the v2 promo look and motion with real data input. Open it in a browser and click **Replay** to see it. Port it; don't redesign it.

### 2.1 Port
- Move the `BanyanAscii` class and `toTraceModel()` to `web/src/ascii/BanyanAscii.ts` (TypeScript, strict). Keep the public API:
  ```ts
  const r = new BanyanAscii(canvas, { mode: "inline" | "fullscreen", seed: 7, captions: false, onSelect });
  r.play(model); r.showFinal(model); r.resize(); r.destroy();
  ```
- Delete the prototype's demo harness (buttons, `SAMPLE`, `window.__banyan`). Keep `SAMPLE` only as `web/fixtures/trace_attention.json`, with a top-level field `"_note": "hand-picked sample for the promo, not OpenAlex data"`.
- The year→row anchors (`2026, 2017, 2000, 1940 ground, 1900, 1850, 1800, 1763`) move to `shared/yearScale.ts`, so the server's roadmap uses the same scale.
- Bundle IBM Plex Mono (OFL) as base64 woff2 and use it as the first font. The prototype falls back to system monospace.

### 2.2 What the animation must do (matches the video, timings scaled ×0.62 inline)
1. **Grow** from the roots up. Each cell's birth time is its year, so roots appear first, then the trunk, then the canopy. The year counter top-left runs 1763 → 2026 in a serif font; "Banyan Tree" sits top-right.
2. **Search box** (dashed amber border, top center) types **the user's actual query**: `toolInput.paper` from the `trace_lineage` call, not a hard-coded string. Then `found · <year> · <authors/arXiv if known>`.
3. **Seed glows** (pulsing halo) at its year height in the canopy.
4. **Top-3 references box** next to the seed: `TOP 3 REFERENCES · weighted by citations`, with year, title and `#` bars proportional to edge weight. It fills in, then fades when the trace starts.
5. **Backward trace:** the tree dims to about 38%. A bright glowing path (`@ # / \` in `#fff0c2` with an amber `#ffd27a` glow) runs from the seed down to the trunk, through the ground line and down the main root to the oldest node. A halo rides the head. A left year axis appears (2026 … oldest) with a `> yyyy` marker following the head. Each node's label (`year  title`) appears as the head passes.
6. **Forward trace:** from the seed, up and to the right to the newest descendant, labeling as it goes.
7. **Final state:** the counter reads `<oldest> – <newest>`. Labels collapse to years only, except the seed. Tree glow is cached (bitmap) so idle CPU is ~0.

### 2.3 ChatGPT-specific rules (don't drift from these)
- **Inline** (in the chat reply): height **≤480 px**, width = iframe width, `mode: "inline"`, **captions off**. The video's marketing captions ("Search any paper.") never show in ChatGPT.
- **Fullscreen** (sidebar app via `open_banyan`, or when the host switches display mode): `mode: "fullscreen"`, bigger cells, same animation. Re-run `resize()` on host size changes (`hostcontextchanged` / ResizeObserver).
- **Replay rule:** animate only on a *new* tool result. On remount, a widget-state restore, or display-mode switches, call `showFinal()` (save `{ lastAnimatedSeed }` with `window.openai?.setWidgetState`).
- **Click a label or node** → a small popover (title, year, citations, source link) with three buttons wired to the bridge:
  - **Teach me** → `app.callServerTool({ name: "get_micro_lesson", arguments: { paperId } })` → switch to the `cards` view
  - **Save** → `save_to_path` with a fresh `attemptId` (uuid); the button shows "Saved" only after the result returns
  - **Trace this** → `trace_lineage` for that node
  Also call `ox.modelContext?.update(...)` with "User is viewing: <title> (<year>)" so ChatGPT's next reply knows the selection.
- **No network from the widget.** All data arrives via tool results or `callServerTool`.
- **Honesty:** draw only nodes that exist in the `Lineage`. The counter and axis never go below the oldest real node year. If `stoppedBecause` is `no-references`, show a dim line under the oldest node: `roots go deeper — data ends here`.
- **Errors:** if a tool result has `isError: true`, keep the tree, skip the trace, and show the server's message plus one next step (e.g. "Try the arXiv id").
- **Reduced motion:** `showFinal()` immediately.
- **Accessibility:** a visually hidden `<ol>` lists the trace (year, title) for screen readers. The canvas gets `role="img"` and an `aria-label` summary.
- **Performance:** first frame in under 100 ms after the tool result, ≤16 ms per frame, and no work when idle.

### 2.4 Data mapping (`toTraceModel`)
- `seed` = `lineage.seed`. `back` = `lineage.mainLine` minus the seed (newest → oldest). `top3` = the 3 heaviest edges from the seed. `forward` = `lineage.forward` (see below), sorted by year.
- **Contract change needed:** add `forward?: Paper[]` to `Lineage` in `shared/types.ts` (top-3 citing works, AGENTS.md §6 "Forward trace"). Make the edit, then tell the human in one line: "Codex: `trace_lineage` should fill `lineage.forward` (P1); the widget handles it being empty."
- If `forward` is empty, skip step 6 and end on the oldest root.

### 2.5 Check it (≤5 min, no ChatGPT needed)
- Fixture harness (`npm run dev`): replay `trace_attention.json`, a fixture with no `forward`, and a fixture with `stoppedBecause: "no-references"`.
- Playwright: screenshot at t = 1, 3.5, 6, 9, 12, 16 s in both modes. Fail if there are console errors, or if the search box overlaps the canopy top.
- Then rebuild `server/src/widget_html.ts` with `web/build.mjs` and tell the human: "widget ready, Codex can redeploy and Refresh the connection in ChatGPT."

---

## 3. Builder-guide updates that touch your lane

- **One-minute video is required for judging** (screen recording + voiceover, only what we built onsite). Make sure the inline trace and the skill-map tick-up both look clean in a 1-minute capture: no layout jumps, and the counter readable at 1080p.
- **Failures are judged:** every button that writes (Save, level changes) must be safe to click twice. Send the same `attemptId` on retry and show one result.
- **"Visibly changes the result"** (Best Plugin Extension): after an @mention or a panel action, the widget must visibly update (a re-trace, or a bar change). Never update silently.

---

## 4. Order of work (stop at each ✓ and tell the human)

1. Update `shared/types.ts` (skill levels + `forward`) → ✓ tell the human Codex must pull.
2. Port `BanyanAscii.ts` and wire it into the `trace` view against the fixtures → ✓ build `widget_html.ts` (this is P0 for the demo).
3. Popover + bridge actions (Teach me / Save / Trace this) + `modelContext` → ✓ rebuild.
4. `path` view skill map + Quiz me → ✓ rebuild.
5. Fullscreen tree for the sidebar (`view: "tree"`) using the same renderer in `mode: "fullscreen"` → ✓ rebuild.
6. Snapshot script (top 500, then up to 5,000) keeps running in the background throughout.
