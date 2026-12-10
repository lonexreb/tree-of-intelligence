# CLAUDE.md — Banyan Tree ChatGPT plugin (Claude Code's lane)

**Read `AGENTS.md` first. It is the source of truth** (product, rules, contract, publishing). This file adds what Claude Code needs for its lane.
If this file and AGENTS.md disagree, AGENTS.md wins. If AGENTS.md disagrees with official docs, the docs win: tell the human.

## Your lane
- You own **`web/`** (the MCP App widget: ASCII banyan, trace, cards, roadmap, path, fullscreen tree) and **`data/`** (snapshot + card precompute scripts).
- **You also own `server/`** (reassigned by the human on 2026-12-10): the MCP server, tools, OAuth (GitHub) and the learner profile. Commit prefix `server: …`. Codex keeps `plugin/`.
- `shared/types.ts` is the contract. Build against it exactly. If you need a change, stop, propose the diff to the human, and wait.
- Commit prefixes: `web: …`, `data: …`, `prior-work: …`. Small commits, often (timestamps prove what was built today).

## Hackathon guardrails (from AGENTS.md §1, repeated because they disqualify)
- Reusing our earlier ASCII promo code: copy it in a commit titled `prior-work: import ascii renderer from promo` **before** changing it, and add a line to `PRIOR_WORK.md`.
- **Don't use the banyan photograph unless the human confirms its license.** Default: a procedural tree (L-system or space-colonization). Grow it deterministically from a seed so every render matches.
- Font: IBM Plex Mono (OFL), bundled as woff2 base64 in the inline bundle. No CDN fonts or images. The widget makes **no network requests**.

## Widget: what to build (in this order)

### 1. Bridge (`web/src/bridge.ts`)
```ts
import { App } from "@modelcontextprotocol/ext-apps";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";
export const app = new App({ name: "Banyan Tree", version: "0.1.0" });
export const ox = new OpenAIExtensions(app);
// Register handlers BEFORE connect(); message/modelContext/resources are undefined until init and may stay undefined on some hosts.
app.ontoolresult = (r) => route(r.structuredContent as WidgetPayload);
await app.connect();
```
- Call tools without remounting: `await app.callServerTool({ name: "get_micro_lesson", arguments: { paperId } })`.
- Model context (P1): `await ox.modelContext?.update({ content: [{ type: "text", text: `User is viewing: ${title} (${year})` }], structuredContent: { paperId } })`.
- Widget state: `window.openai?.setWidgetState?.({ pathId, selectedId })` (feature-detect; it's synchronous). Read `window.openai?.widgetState` on mount.
- Deep links (sidebar, P2): `ox.deepLink.getCurrent()` on `hostcontextchanged`.
- Everything is feature-detected. The widget must still render on hosts without the OpenAI extensions.

### 2. ASCII engine (`web/src/ascii/`)
- **Reference implementation:** `web/prototype/banyan-ascii.html` reproduces the promo video's tree and trace with real data input. Port it to `web/src/ascii/BanyanAscii.ts` (see CLAUDE_CODE_CHANGES.md §2) instead of building from scratch. The notes below describe what it already does.
- `grid.ts`: a fixed cell grid drawn on a `<canvas>` (cell about 9×16 px inline, 11×20 fullscreen). Each cell has a char, a color and a glow strength. Redraw only changed cells.
- `tree.ts`: a procedural banyan. Canopy (wide crown with aerial-root drops, which is what makes it a banyan), a braided trunk, mirrored and compressed roots below the ground line. Deterministic from a seed.
- `time.ts`: import the year→height map from `shared/` (ground = 1940; roots 1760–1940; trunk 1940–2010; canopy 2010–now, expanded).
- `layout.ts`: place each `Lineage` node at the height for its year. Place it horizontally by branch (snapshot `branch` → a fixed limb). Snap to the nearest wood/leaf cell. Route edges along wood cells (a simple BFS over cells), not straight lines.
- `trace.ts`: animate the `mainLine` first (canopy → trunk → roots), then the side edges, dimmer. Edge glow ∝ `weight`. The year counter top-left shows the year of the cell currently lit (real node years only).
- Chars: foliage `*` `+` `.` deep green (#2E7D32 → #66BB6A by density), wood `#` `|` `/` `\` `_` (near-flat limbs) brown (#6D4C41 → #A1887F), trace amber-white (#FFD180 with a canvas shadowBlur glow), background `#111214`.
- `prefers-reduced-motion`: skip animation and draw the final state.
- Performance: ≤16 ms per frame on a laptop, and the hero animation is ≤2.5 s. Inline is ≤480 px tall.

### 3. Views (`web/src/views/`)
| view | Content | Interactions |
|---|---|---|
| `trace` | Tree + lit lineage + a legend line (`oldest root: <title>, <year> · stopped: <reason>`) | Click/keyboard a node → popover (title, year, citations, link) with **Teach me** → `get_micro_lesson`, **Save** → `save_to_path`, **Trace this** → `trace_lineage` |
| `cards` | One `MicroCard` at a time, kind badge, ≤40 words, `math` in monospace | ←/→, dots, **Reveal** on `check`, **Save to path** |
| `roadmap` | Stages as tree bands (roots → trunk → branch), 3–6 papers each | Click → trace or teach |
| `path` | **The Socratic tutor's skill map** for the side panel (see below) | Click a row → trace; "Quiz me" → `app.sendFollowUpMessage`-style follow-up "Quiz me on <title>" (feature-detect `ui/message`) |
| `tree` | Fullscreen whole banyan with labeled branches + search box (calls `search_papers`) + path overlay | Search → highlight; click → trace |

**Skill map (`path` view)**, matching the format in `plugin/skills/socratic-tutor/SKILL.md` (Jane Street, MIT), drawn in the same monospace grid style as the tree:
```
Path: post-training RL                   overall: ██████░░░░ 58%
-----------------------------------------------------------------
Attention Is All You Need   2017   [████████░░]  4/5  * independent
PPO                         2017   [██████░░░░]  3/5  <- current focus
Policy Gradient Methods     1999   [██░░░░░░░░]  1/5  ⟳ due
-----------------------------------------------------------------
```
- Bars: U+2588 `█` filled, U+2591 `░` empty; 2 cells per level (10 cells = 5/5). Level labels: 0 unaware · 1 heard of it · 2 can follow along · 3 can do with help · 4 can do independently · 5 can teach it.
- `* independent` at ≥4, `<- current focus` on the lowest non-done item, `⟳ due` when `due` has passed (sort those first).
- When a level changes, animate the bar filling (≤400 ms; skip under reduced motion) and briefly glow the row in the trace amber.
- Read `level`, `checks`, `due`, `targetLevel` and `overall` from `StudyPath` in `shared/types.ts`. Add a fixture `fixtures/path_skillmap.json` with mixed levels and one due item.

Every view also renders a plain-text **fallback list** (hidden visually, readable by screen readers).
UI copy rule: no paragraphs. Labels ≤6 words, tooltips ≤20 words.

### 4. Build (`web/build.mjs`)
- `esbuild src/main.tsx --bundle --format=esm --jsx=automatic --minify` → read the output → escape `</script` as `<\/script` → wrap in a full HTML doc with `<script type="module">` and the inlined font → write `server/src/widget_html.ts` as `export const WIDGET_HTML = <JSON.stringify(html)>;` (no manual escaping).
- Keep the bundle small (target <400 KB): React 19 + your code. No chart libraries.
- `npm run dev` serves `web/` with a fake host that replays `fixtures/*.json` as tool results, so you can iterate without ChatGPT.

## Data lane (`data/`)

### `scripts/build_snapshot.ts` (see AGENTS.md §13)
- Read `OPENALEX_API_KEY` from env (never hard-code; never commit). Use the `api_key` query param.
- Pull up to **5,000 most-cited AI works**: `sort=cited_by_count:desc`, `per_page=200`, cursor paging, `select=` only the fields needed. Find the subfield ids at runtime with `/subfields?search=artificial intelligence` (and computer vision, linguistics/NLP). Print them for the human.
- Force-include the 5 demo seeds by arXiv DOI `10.48550/arXiv.<id>`.
- For each work, compute `top3RefIds` = its 3 most-cited `referenced_works` (batch-resolve ≤100 ids per call with `filter=openalex:`).
- Assign `branch` with keyword/subfield rules. Write `data/snapshot.json` in the compact form. Log the count, size and the budget used (`X-RateLimit-*` headers).
- **Ship the top 500 first** (hand off to Codex at about T+25), then let the full 5,000 run finish in the background.

### `scripts/precompute_cards.ts` (optional, P1)
- For the demo seeds + their main-line nodes, call the server's card generator (or the OpenAI API directly with the same prompt and schema) and write a KV bulk file `data/cards.kv.json` for `wrangler kv bulk put`. Don't put the OpenAI key in any file.

## Definition of done (your lane)
- [ ] `trace` view renders all 5 seed fixtures, then live results inside ChatGPT
- [ ] `widget_html.ts` handed off by T+20 (P0) and updated after each view lands
- [ ] cards, path, roadmap and tree views work with `callServerTool` round-trips
- [ ] `path` view draws the tutor's skill map (bars, levels, focus marker, due badges) and animates level changes
- [ ] reduced-motion + text fallback present; inline height ≤480 px
- [ ] snapshot: top 500 by T+25; 5,000 when the run finishes; counts logged
- [ ] `PRIOR_WORK.md` lists anything imported
