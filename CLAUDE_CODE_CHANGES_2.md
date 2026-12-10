# Paste into Claude Code — Bruno-style cards with small diagrams (ChatGPT widget)

Still one target: the **ChatGPT plugin widget**. This only changes the `cards` view in `web/`. Your lane is unchanged.

## 0. Pull first
- `plugin/skills/bruno-micro-lesson/SKILL.md` was rewritten. Read its "Diagrams" and "Not overwhelming" sections: they are your UI spec.
- `AGENTS.md` §5 changed: `CardKind` has new kinds (`notice`, `derivation`, `algorithm`, `misconception`), and `MicroCard` gained `plain`, `diagram`, `caption` and `question`. Copy the new `CardKind`, `Diagram` and `MicroCard` into `shared/types.ts`, then tell the human in one line: "Codex: card JSON now has an optional `diagram`; see AGENTS.md §10."

## 1. Cards view (`web/src/views/Cards.tsx`)
- One card on screen at a time. Header breadcrumb: `Card 3 of 6 · root of "<seed title>"`. Footer: ← →, dots, and keyboard arrows.
- Layout, top to bottom: kind badge (small caps, amber) → title → body (≤40 words) → diagram (if any) → caption (dim, 1 line) → action row.
- **Reveal on tap, never all at once:**
  - `definition`: body first; tap "In plain English" to show `plain`.
  - `derivation` (`diagram.type === "steps"`): one line per tap; each line shows `expr` with `(why)` dim on its right.
  - `check`: "Question N." + `ask`; tap "Answer" to show `answer`. Bold the leading Yes/No or number.
  - `misconception`: "A common misconception…" then tap "Actually…".
- Motion only on tap (≤250 ms fades). Respect reduced motion.
- **Save to path** (fresh `attemptId`) and **Quiz me** (follow-up message "Quiz me on <title>") sit in the action row of the last card.
- Inline height ≤480 px. If a card overflows, that's a content bug: log it and clip with a fade rather than scrolling.

## 2. Diagram renderers (`web/src/diagrams/*.tsx`), drawn in the Banyan ASCII style
Reuse the monospace grid and palette from `BanyanAscii.ts`: dim structure (`#55524e`), text `#e8e6e3`, the **new thing** in amber glow `#ffd27a`. Use at most 3 colors and ≤7 labels. Each renderer also outputs a text alternative (`aria-label` + hidden list).

| `type` | Draw it as | Example |
|---|---|---|
| `loop` | Two boxed labels side by side with labeled arrows above and below | `┌Agent┐ ──action──▶ ┌Environment┐` / `◀──state, reward──` |
| `grid` | ≤5×5 box grid with cell numbers; start `S`, goal `G`, bad `~`, wall `█`; policy arrows `↑↓←→`; the `new` cell glows | the gridworld running example |
| `graph` | ≤6 nodes on a row or arc, edges as `──p=0.8──▶` | a 3-state chain |
| `cycle` | 2–4 steps in a ring with `↻` | `evaluate → improve ↻` |
| `table` | box-drawing table, the `highlight` cell glows | a policy, states × actions |
| `curve` | ASCII sparkline (`▁▂▃▄▅▆▇█`) with a 1-line label | a learning curve |
| `steps` | numbered lines, one revealed per tap, `(why)` dim | a 4-line derivation |

Invalid or over-limit diagram → render the card without it (never crash). Log it once.

## 3. Fixtures and checks
- Add `web/fixtures/lesson_attention.json`: 6 cards (hook → intuition with `loop` → definition with `plain` → derivation with `steps` → misconception → check `question.n = 1`), running example "the cat sat down". Mark it `"_note": "hand-written sample"`.
- Add `web/fixtures/lesson_ppo.json`: 5 cards using the `grid` running example and a `cycle`.
- Playwright: screenshot every card in both fixtures, inline width 760 px. Fail on console errors, any card taller than 480 px, or a body over 40 words.
- Rebuild `server/src/widget_html.ts`, then tell the human: "cards ready, Codex can redeploy."

## 4. Order (stop and report at each ✓)
1. Types → ✓  2. Cards view with reveal-on-tap, no diagrams → ✓ rebuild  3. `steps`, `loop`, `grid` renderers → ✓ rebuild  4. `cycle`, `table`, `graph`, `curve` → ✓ rebuild.
If time is short, stop after step 3: those three cover most lessons.
