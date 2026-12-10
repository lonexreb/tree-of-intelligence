# AGENTS.md — Banyan Tree of Intelligence · ChatGPT plugin (Built for ChatGPT Hackathon)

> Source of truth for every coding agent in this repo (Codex reads this file; Claude Code reads CLAUDE.md, which points here).
> If anything here conflicts with official docs, **the docs win** — fix this file and tell the human.
> Lines marked **VERIFY** are assumptions we could not confirm before the event. Check them first, in the docs, before you build on them.

---

## 0. TL;DR (read this even if you read nothing else)

- **Product:** *Banyan* — a ChatGPT plugin that turns AI research into **micro, interactive lessons**. Ask about any paper and you get its **root lineage** (top-3 most-cited references, recursively, as far back as data allows), drawn as a **glowing ASCII banyan tree**. Each root comes with **Bruno-style micro-cards** (one idea per card, ends with a check question), and you can save it to a **study path** that updates itself when new papers land on your branch.
- **One-line use case (for judges):** *"Pick any AI paper and in 10 seconds see where it came from, learn its roots in 5 tiny cards, and keep a study path that grows as new papers drop — without leaving ChatGPT."*
- **Hard deadline:** submissions are due **4:00 PM PT** (Cerebral Valley form). Required for judging (builder guide): **all team members on the form**, a **one-minute screen-recording video with voiceover** of what we built onsite (light editing), and the **Codex/ChatGPT thread IDs**. The participant guide also asks for a plugin draft **.zip uploaded at platform.openai.com/plugins**, so do that too. Upload an early draft as soon as P0 works, then re-upload. Plugin Directory review is encouraged but not required.
- **Builder guide:** https://built-for-chatgpt-dec-2026.openai.chatgpt.site/ (has a Download Markdown link). Note the **starting commit** in Codex before building.
- **Lanes (updated 2026-12-10 by the human):** Claude Code owns `server/`, `web/` and `data/` (MCP server, tools, widget, snapshot). Codex owns `plugin/` (manifest, packaging, skills text). The shared contract lives in `shared/types.ts`. **Never edit outside your lane** without asking the human.
- **Priority ladder:** P0 (inline trace + upload) → P1 (cards, path panel, sidebar, @mentions) → P2 (MCP Events → Dot). **Cut from the top of P2 down.** Never cut P0 or the upload.

---

## 1. Hackathon rules that change how we build

| Rule (from participant guide) | What it means for us |
|---|---|
| Demo must **only** show what we built during the hackathon | Prior work (our earlier ASCII promo renderer, earlier research) must be listed in `PRIOR_WORK.md` and named in the demo. Every commit today has a timestamp, so commit often. |
| Building on an existing product is OK only if **new contributions are clearly distinguished** | Copied prior code goes into a commit titled `prior-work: import <thing>` **before** any changes. Changes go in separate commits. |
| Disqualified for using code, data or assets **we don't have rights to** | **No photograph-derived ASCII tree unless the photo's license is confirmed.** Default: a procedurally generated tree. Data: OpenAlex (CC0) and arXiv metadata. alphaXiv: links and metadata from its official API/MCP only, no scraping. Fonts: OFL-licensed only (IBM Plex Mono). |
| Submission needs a **plugin draft .zip uploaded** | The packaging task (§9) is P0, not polish. |
| Submission asks for **Codex/ChatGPT thread IDs** | Codex does real work on server and plugin. Keep Codex threads per task and don't delete them. At the end, ask Codex to list the thread IDs for this project. |
| Judges ask **"how did the team use OpenAI models during development"** | (1) Codex built the server and plugin. (2) GPT generates and caches the micro-cards through the OpenAI API ($250 credits). (3) Plugin Creator helps prepare review info. Write this down in `DEMO.md`. |
| Teams of 1–3, all added to the submission | The human handles this. |
| Third-party code must be clearly marked | `plugin/skills/socratic-tutor/` is **Jane Street's MIT-licensed skill** (github.com/janestreet/agent_skills). Commit it unchanged first (`prior-work: import socratic-tutor skill (Jane Street, MIT)`), keep `LICENSE.md` beside it, then commit our "Banyan Tree adaptation" section separately. List it in `PRIOR_WORK.md` as third-party. |

### Judging criteria → what we show

| Criterion (25% each) | Our answer |
|---|---|
| User value | Learners and engineers drowning in papers get "where did this come from + learn it in 5 cards + a path that keeps itself current". It extends a product already in progress. |
| Use of plugins | Interactive MCP App widget, **sidebar app** (global entrypoint), **conversation side panel** (thread entrypoint), **composer @mentions**, **MCP Events → Dot**, skills (Bruno teaching style + onboarding). A plain web app can't put a living study path beside your chat or wake your Dot when a paper drops. |
| Technical execution | Deterministic lineage algorithm, KV caching, idempotent writes, signed webhooks, tool annotations, 5+3 review test cases, an inspector-verified schema. |
| Live demo + originality | Everything runs live in ChatGPT. Pre-baked snapshot means no network surprises. The ASCII banyan look is ours. The demo shows why you'd come back: the path remembers your levels and new papers arrive. |

Judges score the 1-minute video and the live demo with the same rubric (0–10 per criterion, 40 total). Builder-guide wording to aim at:
- **User value:** a person, **dot** or agent finishes a task in their usual workflow **and can check the result** → every trace node links to its source; levels show the evidence.
- **Use of plugins:** ChatGPT uses the plugin's **skills, tools or UI** to finish the task.
- **Technical execution:** works as designed and **handles failures safely**; e.g. a write tool **records each attempt but applies it once** → `save_to_path` takes an `attemptId` and is idempotent; failed tools return `isError: true` plus what to try next.
- **Best Plugin Extension:** a native ChatGPT interaction **makes a choice or edit easier and visibly changes the result** → @mention a paper and the trace/path changes; marking a level in the side panel visibly updates the skill map.
- **Best Dot Integration:** a dot uses the plugin **in its own conversation** to advance the user's goal, apply context and **respect limits the user set** → the dot adds at most N cards a day, only on the branches the user picked.
- **Best Use of MCP Spec:** an **identifiable MCP tool call or event** completes the task and **handles failures/retries safely** → signed events, reused `eventId` on retry, idempotent writes.

Prize targets: main prize, **Best Plugin Extension** (sidebar + panel + mentions), **Best Dot Integration** (MCP Events), **Best Use of MCP Spec** (MCP Apps + Events + form elicitation done to spec).

---

## 2. Glossary (plain English)

- **MCP (Model Context Protocol):** a standard way for an AI app (ChatGPT) to call tools on our server.
- **MCP App / widget:** an HTML page our server returns as a `ui://` resource. ChatGPT shows it in a sandboxed iframe inside the chat.
- **Render tool vs data tool:** a render tool has `_meta.ui.resourceUri`, so ChatGPT shows the widget. A data tool returns data only.
- **Plugin:** a ZIP with `plugin.json` (identity and listing), `mcp.json` (one remote MCP server), `skills/` (instructions for ChatGPT) and `assets/`.
- **Extensions (OpenAI MCP Extensions):** extra ChatGPT surfaces: sidebar app, thread side panel, composer @mentions, settings, file viewers, deep links, model context, rich forms.
- **MCP Events:** our server tells ChatGPT "something happened" (a new paper) through a signed webhook. A **Dot** (an always-on ChatGPT agent) or a Work chat subscribes and acts.
- **Dot:** a persistent ChatGPT agent with its own computer. It uses installed plugins.
- **OpenAlex:** an open catalog of scholarly works (CC0). It gives us `referenced_works` and `cited_by_count`.
- **KV:** Cloudflare Workers key-value storage.

---

## 3. Architecture

```
ChatGPT (web/desktop)                      Cloudflare Worker  (https://banyan-mcp.<acct>.workers.dev  or  a custom domain)
 ├─ chat: @Banyan trace "Attention…"  ──►  POST /mcp  (MCP streamable HTTP)
 │    └─ widget iframe (ui://banyan/app.html)   ├─ tools: search_papers, trace_lineage, get_micro_lesson,
 │         ◄── JSON-RPC postMessage bridge ──►  │         build_roadmap, save_to_path, get_study_path, open_banyan, whats_new
 ├─ sidebar: Banyan (global entrypoint)         ├─ extensions: mentions handler, entrypoints, (settings)
 ├─ side panel: Study path (thread entrypoint)  ├─ events: events/list|subscribe|unsubscribe  → webhooks to ChatGPT
 └─ Dot / Work chat ◄── signed webhook ─────────┤  GET /.well-known/openai-apps-challenge   (domain verification)
                                                ├─ GET /privacy /terms /support /           (HTTPS review URLs)
                                                ├─ cron (every 15 min) → poll new papers → fire events
                                                └─ POST /admin/demo-event  (secret-protected; fires a real event on cue)
   Data:  data/snapshot.json (bundled, compact)  +  KV: work:*, trace:*, cards:*, path:*, sub:*
   Upstream: OpenAlex API (key in secret)  ·  alphaXiv official API/MCP (VERIFY auth)  ·  arXiv API (fallback)  ·  OpenAI API (cards)
```

**Stack:** TypeScript everywhere. Cloudflare Workers (`compatibility_flags: ["nodejs_compat"]`), Wrangler, KV. MCP: `@modelcontextprotocol/sdk` + `@modelcontextprotocol/ext-apps` (+ `/server`) + `@openai/mcp-extensions`. Widget: React 19, esbuild, a single inlined bundle. No external network calls from the widget.

**Codex setup (builder guide):** run `codex mcp list`; if the OpenAI Docs MCP is missing, run `codex mcp add openaiDeveloperDocs --url https://developers.openai.com/mcp` and start a new session. Read https://developers.openai.com/plugins/llms.txt and https://developers.openai.com/plugins/build/extensions.md, and the sample AGENTS.md at github.com/openai/mcp-extensions. Use Plugin Creator (`$plugin-creator` in the CLI) for packaging, and Plugin Eval (github.com/openai/plugins → plugins/plugin-eval) to check the package. ChatGPT Sites can also host the server if Workers fails.

**VERIFY (first 10 min, Codex):** how to serve `McpServer` over streamable HTTP inside a Worker. Options, in order: (a) the pattern in OpenAI's example plugin `openai/mcp-extensions/plugins/bits-and-bolts`; (b) Cloudflare's `createMcpHandler` (agents SDK); (c) `@modelcontextprotocol/server`'s `createMcpHandler`. Pick the first one that passes `npx @modelcontextprotocol/inspector --cli <url>/mcp --method tools/list`. **Time box: 15 min.** If none work, fall back to Node + Hono deployed to Fly or Render and tell the human immediately.

---

## 4. Repo layout and lanes

```
banyan-plugin/
├── AGENTS.md  CLAUDE.md  PRIOR_WORK.md  DEMO.md  README.md
├── shared/types.ts                 # contract — written first (§5); changes need both lanes' agreement
├── server/                         # ── CLAUDE LANE (reassigned) ──
│   ├── wrangler.jsonc              # name, main, nodejs_compat, kv_namespaces, triggers.crons, vars
│   ├── src/worker.ts               # fetch router: /mcp, /.well-known/..., /privacy, /terms, /support, /admin/demo-event; scheduled()
│   ├── src/server.ts               # createServer(env): McpServer + OpenAIExtensions + tool/resource registration
│   ├── src/tools/*.ts              # one file per tool
│   ├── src/lineage.ts              # trace algorithm (§6)
│   ├── src/openalex.ts             # typed client, batching, caching, backoff
│   ├── src/papers_new.ts           # alphaXiv → arXiv fallback for new papers
│   ├── src/cards.ts                # OpenAI API card generation + KV cache
│   ├── src/events.ts               # MCP Events (§8)
│   ├── src/store.ts                # KV helpers (idempotent writes)
│   └── src/widget_html.ts          # GENERATED by web build — do not hand-edit
├── plugin/                         # ── CODEX LANE ──  (zipped and uploaded)
│   ├── plugin.json  mcp.json
│   ├── skills/bruno-micro-lesson/SKILL.md
│   ├── skills/socratic-tutor/SKILL.md   # Jane Street (MIT) + our adaptation section — see §10.1
│   ├── skills/socratic-tutor/LICENSE.md # keep: MIT requires the notice
│   ├── skills/onboarding/SKILL.md
│   └── assets/icon.png  assets/logo.png
├── web/                            # ── CLAUDE LANE ──
│   ├── src/main.tsx                # App bridge connect, view router (trace | roadmap | path | tree | cards)
│   ├── src/bridge.ts               # App + OpenAIExtensions(app) wrapper, feature detection
│   ├── src/ascii/                  # grid, tree generator, year→height map, trace highlight, glow
│   ├── src/views/*.tsx
│   ├── fixtures/*.json             # sample tool outputs that match shared/types.ts
│   └── build.mjs                   # esbuild → inline → writes ../server/src/widget_html.ts
└── data/                           # ── CLAUDE LANE ──
    ├── scripts/build_snapshot.ts   # OpenAlex → data/snapshot.json
    ├── scripts/precompute_cards.ts # optional, top-N cards → KV bulk JSON
    └── snapshot.json
```

**Commit rules:** small commits, and the message says the lane: `server: …`, `web: …`, `plugin: …`, `data: …`, `prior-work: …`. Never commit secrets. `.dev.vars` is gitignored.

---

## 5. Shared contract — `shared/types.ts` (write this FIRST, verbatim, then build against it)

```ts
export type WorkId = string;            // OpenAlex short id, e.g. "W2963403868"
export interface Paper {
  id: WorkId;
  title: string;
  year: number;
  citedBy: number;                      // OpenAlex cited_by_count
  arxivId?: string;                     // "1706.03762"
  doi?: string;
  url: string;                          // landing page (arXiv/alphaXiv/DOI)
  branch?: Branch;                      // roadmap branch, if known
  inSnapshot: boolean;
}
export type Branch =
  | "foundations" | "linear-algebra" | "probability" | "optimization"
  | "nlp-pre-transformer" | "attention-transformers" | "pretraining" | "midtraining"
  | "post-training-alignment" | "rl" | "reasoning" | "serving-inference" | "vision" | "other";

export interface LineageEdge { from: WorkId; to: WorkId; weight: number; } // from = child (newer), to = reference (older); weight 0..1 among siblings
export interface Lineage {
  seed: WorkId;
  nodes: Paper[];
  edges: LineageEdge[];
  mainLine: WorkId[];                   // seed → … → oldest, following the top-1 reference each hop
  oldestYear: number;
  stoppedBecause: "no-references" | "year-floor" | "max-depth" | "max-nodes";
  generatedAt: string;                  // ISO
}

export type CardKind = "hook" | "intuition" | "example" | "definition" | "notice" | "derivation" | "algorithm" | "misconception" | "check" | "connect";
// One small diagram per card (Bruno style). All limits are enforced by zod; an over-limit diagram is dropped, the card kept.
export type Diagram =
  | { type: "loop"; a: string; b: string; arrows: { label: string; dir: "a->b" | "b->a" }[] }                       // ≤3 arrows
  | { type: "grid"; rows: number; cols: number; cells?: { r: number; c: number; label?: string; kind?: "start" | "goal" | "bad" | "wall" | "new" }[];
      arrows?: { r: number; c: number; dir: "u" | "d" | "l" | "r" }[] }                                              // ≤5×5
  | { type: "graph"; nodes: { id: string; label: string }[]; edges: { from: string; to: string; label?: string }[] } // ≤6 nodes
  | { type: "cycle"; steps: string[] }                                                                              // 2–4 steps
  | { type: "table"; head: string[]; rows: string[][]; highlight?: [number, number] }                              // ≤4×4
  | { type: "curve"; points: number[]; label: string }                                                              // ≤40 points
  | { type: "steps"; lines: { expr: string; why: string }[] };                                                      // ≤6 lines, one revealed per tap
export interface MicroCard {
  kind: CardKind; title: string;
  body: string;                         // ≤ 40 words, ≤ 2 sentences
  plain?: string;                       // definition cards: the plain-English restatement
  math?: string;                        // unicode math; symbols must be introduced on an earlier card
  diagram?: Diagram; caption?: string;  // caption stands alone: what to look at
  question?: { n: number; ask: string; answer: string; type: "conceptual" | "computational" | "derivation" | "reflective" }; // check cards
}
export interface MicroLesson { paper: Paper; cards: MicroCard[]; model: string; cached: boolean; }

export interface RoadmapStage { label: string; branch: Branch; papers: Paper[]; }
export interface Roadmap { goal: string; stages: RoadmapStage[]; }

export type PathStatus = "todo" | "learning" | "done";
// Socratic-tutor levels: 0 unaware · 1 heard of it · 2 can follow along · 3 can do with help · 4 can do independently · 5 can teach it / edge cases
export type SkillLevel = 0 | 1 | 2 | 3 | 4 | 5;
export interface LevelCheck { at: string; level: SkillLevel; evidence: string; } // evidence = one line of what the user actually showed
export interface PathItem {
  paper: Paper; status: PathStatus; addedAt: string;
  level: SkillLevel;                    // default 0; status derives from it: 0 → todo, 1–3 → learning, ≥ target → done
  checks: LevelCheck[];                 // newest last; a raise needs ≥2 checks (tutor rule)
  due?: string;                         // spaced-review date (ISO); set on each check: +1d, +3d, +7d by level
}
export interface StudyPath {
  pathId: string; title: string; goal: string; branches: Branch[]; items: PathItem[]; updatedAt: string;
  targetLevel: 4 | 5;                   // tutor default 4; 5 if the user asked for full mastery
  overall: number;                      // 0..1 = mean(level) / targetLevel, capped at 1 — drives the skill-map header bar
}

// Widget view selection: every render tool returns structuredContent with `view`.
export type WidgetPayload =
  | { view: "trace"; lineage: Lineage; levels?: TraceLevels }
  | { view: "cards"; lesson: MicroLesson }
  | { view: "roadmap"; roadmap: Roadmap }
  | { view: "path"; path: StudyPath }
  | { view: "tree"; highlight?: WorkId[]; pathId?: string };

// Where the signed-in learner is on this lineage (from their study path); drives node glow on the banyan.
export interface TraceLevels { byId: Record<WorkId, SkillLevel>; focus?: WorkId; due: WorkId[]; }

// Adaptive learning: one per signed-in user, KV `learner:{userId}`. Never holds raw chat or email.
export interface LearnerProfile {
  userId: string;                       // opaque hash of the GitHub user id
  background?: string;                  // newest `learnerContext` from ChatGPT, ≤ 300 chars
  goal?: string;
  misconceptions: { paperId: WorkId; text: string; at: string }[]; // newest last, capped at 20
  checks: { right: number; wrong: number };                          // check-question outcomes
  cardUsage: { opened: number; revealedEarly: number };
  updatedAt: string;
}
export type InteractionEvent = "card_open" | "reveal_early" | "check_answer";

export interface NewPaperEvent { arxivId: string; title: string; branch: Branch; url: string; why: string; } // MCP Events payload
```

---

## 6. Lineage algorithm (`server/src/lineage.ts`)

Goal: show where a paper came from, honestly. **Never invent edges.** If the data runs out, say so in the UI ("the roots go deeper; the data ends here").

```
trace(seed, opts = { beam: 3, fullDepth: 2, maxDepth: 14, maxNodes: 60, yearFloor: 1760 })
  refs(p)   = OpenAlex referenced_works of p, resolved in batches of ≤100 ids
              (filter=openalex:W1|W2|…&select=id,display_name,publication_year,cited_by_count,ids,doi)
  rank(refs)= sort by citedBy desc, then year asc; drop refs whose year > child.year (bad data)
  level 1..fullDepth : expand top-`beam` refs of every frontier node
  level > fullDepth  : expand only top-1 ref of each frontier node (keeps the graph readable)
  dedupe by id; a node keeps its first parent as the tree parent, and later parents become extra edges
  edge.weight = ref.citedBy / Σ citedBy of the chosen siblings
  mainLine    = from seed, follow top-1 each hop
  stop at: no refs | year < yearFloor | depth = maxDepth | nodes = maxNodes  → set stoppedBecause
```

- **Seed resolution** (`search_papers` / `trace_lineage` input): accept a title, arXiv id, DOI or OpenAlex id. Order: snapshot exact/fuzzy title → arXiv id via DOI `10.48550/arXiv.<id>` → OpenAlex `search=`. Never hard-code OpenAlex ids. Resolve them.
- **Cache:** `work:{id}` (30 d), `trace:{id}:{hash(opts)}` (7 d). Pre-warm traces for the 5 demo seeds (§11) at deploy time.
- **Forward trace (P1, optional):** top-3 citing works by `filter=cites:{id}&sort=cited_by_count:desc&per_page=3`. Use it for "where this went next".
- **Rate limits:** OpenAlex requires a free API key (secret `OPENALEX_API_KEY`; $1/day free budget, max 100 req/s). Singleton calls are cheapest. Batch with `filter=openalex:` (≤100 ids). Use exponential backoff on 429.
- Old papers (before about 1950) often have no `referenced_works` in OpenAlex. That's expected, so stop gracefully. **Do not claim "back to 1760" unless the data shows it.**

### Year → height mapping (shared by server roadmap and widget)
Ground line = 1940. Roots = 1760–1940 (below ground, compressed). Trunk = 1940–2010. Canopy = 2010–now (expanded, since most papers live here). A piecewise-linear map is fine, and both lanes import it from `shared/`.

---

## 7. Tools (Claude lane) — names, schemas, annotations

Every tool needs: `title`, an action-first `description` ("Use this when…"), a zod `inputSchema` + `outputSchema`, and **annotations** `{ readOnlyHint, destructiveHint, openWorldHint }`. Only render tools carry `_meta.ui.resourceUri`. Return both `content` (short text the model reads) and `structuredContent` (the typed payload). Keep tools useful without the UI.

| Tool | Kind | Input | Output | Annotations | Notes |
|---|---|---|---|---|---|
| `search_papers` | data | `{ query: string, limit?: 1..10 }` | `{ papers: Paper[] }` | RO, not destructive, openWorld | Snapshot first, then OpenAlex |
| `trace_lineage` | **render** (`view:"trace"`) | `{ paper: string, depth?: 1..14, learnerContext? }` | `WidgetPayload` | RO, openWorld | The hero tool. `openai/toolInvocation/invoking`: "Tracing roots…", `invoked`: "Roots traced." |
| `get_micro_lesson` | **render** (`view:"cards"`) | `{ paperId: WorkId, level?: "new"\|"some"\|"expert", learnerContext? }` | `WidgetPayload` | RO | Cards from KV cache, else OpenAI API (§7.1) |
| `build_roadmap` | **render** (`view:"roadmap"`) | `{ goal: string, branches?: Branch[], learnerContext? }` | `WidgetPayload` | RO | Stages pulled from the snapshot by branch and year |
| `save_to_path` | data (write) | `{ pathId?: string, paperId: WorkId, attemptId: string, status?: PathStatus, level?: SkillLevel, evidence?: string, targetLevel?: 4\|5 }` | `{ path: StudyPath }` | **not RO**, not destructive, not openWorld, **sign-in** | Idempotent; creates the path if `pathId` is missing (returns a new slug). A `level` without `evidence` is rejected. Appends a `LevelCheck`, sets `due`, recomputes `status` and `overall` |
| `get_study_path` | **render** (`view:"path"`) | `{ pathId?: string, learnerContext? }` | `WidgetPayload` | RO, **sign-in** | Also registered as the **thread (side panel) entrypoint**. The widget draws the tutor's skill map. Returns the items due for review first |
| `open_banyan` | **render** (`view:"tree"`), `visibility:["app"]` | `{ pathId?: string }` | `WidgetPayload` | RO | **Global (sidebar) entrypoint**, preferred display `fullscreen` |
| `whats_new` | data | `{ branches?: Branch[], days?: 1..14 }` | `{ papers: NewPaperEvent[] }` | RO, openWorld | alphaXiv → arXiv fallback |

| `log_interaction` | data (write), `visibility:["app"]` | `{ attemptId: string, paperId: WorkId, event: "card_open"\|"reveal_early"\|"check_answer", correct?: boolean }` | `{ ok: true }` | not RO, idempotent, **sign-in** | Widget-only; feeds the learner profile's usage signals |
| `get_profile` | data, `_meta["openai/profile"]: true` | `{}` | `{ id: string }` | RO, **sign-in** | Stable opaque id (hash of the GitHub user id) |

`learnerContext?: string` (≤300 chars): the tool description asks ChatGPT to fill it from what it already knows about the user (background, goal, pace). ChatGPT apps cannot read ChatGPT memory; this argument is the only bridge. The server keeps only the newest summary in the learner profile, never raw chat.

**Adaptive learning:** each signed-in user has a `LearnerProfile` in KV `learner:{userId}` (levels via paths, misconceptions from `save_to_path` evidence, check hit rate, card usage from `log_interaction`). `get_micro_lesson` feeds it into the card prompt (depth, running example, a misconception card); every render tool adds a one-line learner note to its text `content`.

No delete tools. A refusal is better than a destructive action.

### 7.1 Card generation (`server/src/cards.ts`) — our in-product use of OpenAI models
- Model from env `OPENAI_MODEL` (**VERIFY** the current model id in the OpenAI API docs. Pick a fast, cheap one). Key in secret `OPENAI_API_KEY`.
- Input: paper metadata + abstract (rebuild OpenAlex's inverted-index abstract) + its 3 top refs + learner level.
- Output: **strict JSON** that matches `MicroCard[]` (use structured outputs / JSON schema). 4–6 cards. Apply the Bruno rules (§10). Validate with zod and retry once on failure.
- Cache in `cards:{id}:{level}` forever. Pre-generate for the demo seeds and their main lines.

### 7.2 Extensions (Codex lane; Claude's widget consumes them)
```ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OpenAIExtensions } from "@openai/mcp-extensions/server";
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
const server = new McpServer({ name: "banyan", version: "0.1.0" });
const ox = new OpenAIExtensions(server);
```
- **Widget resource:** `ui://banyan/app.html`, `mimeType: RESOURCE_MIME_TYPE` (`text/html;profile=mcp-app`), `text: WIDGET_HTML`, `_meta: { ui: { prefersBorder: true }, "openai/ui": { availableDisplayModes: ["inline","fullscreen"], preferredDisplayMode: "inline" } }`. Set CSP per the docs (**VERIFY** field names in the "Content Security Policy" section of developers.openai.com/plugins/build/chatgpt-ui). The widget fetches nothing, so keep the CSP empty or minimal.
- **Sidebar app:** on `open_banyan`: `_meta: { ui: { resourceUri, visibility: ["app"] }, "openai/ui": { entrypoints: [{ type: "global", quickAction: { title: "Trace a paper", target: { type: "tool", name: "trace_lineage", arguments: {} } } }] } }`.
- **Side panel:** on `get_study_path`: `"openai/ui": { entrypoints: [{ type: "thread" }] }` (**VERIFY** in `docs/spec.md#thread-entrypoint`; the TS README doesn't show it).
- **Composer @mentions:** `ox.mentions.setHandler(async ({ query }) => ({ items: await searchMentions(query) }))`. Items = snapshot papers (**VERIFY** the item shape in the spec, `#composer-at-mentions`). Docs show this on the **desktop app**. Demo it there.
- **Rich form (P2, nice for the "MCP spec" prize):** onboarding asks the learner's goal and branches with `ox.elicitInput({ mode: "form", requestedSchema })` and `x-openai-suggestions`. OpenAI-registered servers require **MRTR** (multi-round-trip requests), so **VERIFY** SDK support. If it isn't supported, skip it.
- **Model context (P1):** the widget calls `modelContext.update` with the selected node ("User is looking at: <title> (year)") so follow-up questions work.

---

## 8. MCP Events → Dot (P2, Codex lane, time box 25 min)

Event: **`paper.new_on_path`**. "A new paper appeared on one of this study path's branches."

- Advertise `events` in capabilities. Implement `events/list`, `events/subscribe`, `events/unsubscribe` on the same endpoint as the tools.
- `events/list` → `[{ name: "paper.new_on_path", description, delivery: ["webhook"], inputSchema: { pathId: string, branch?: Branch }, payloadSchema: NewPaperEvent }]`.
- `events/subscribe` (`name, arguments, delivery: { mode: "webhook", url, secret: "whsec_…" }, cursor`): validate the args, check that the secret's base64 decodes to 24–64 bytes, **verify the callback** (signed `{"type":"verification","challenge":…}`, require a 2xx that echoes the challenge, compared in constant time; on failure return error `-32015` with `data.reason`). Store in KV `sub:{id}`. Return deterministic `{ id, refreshBefore, cursor, truncated }`. Idempotent (canonical JSON of the args).
- **Delivery:** one JSON event per request `{ eventId, name, timestamp, data, cursor }`, ≤256 KiB. Headers: `webhook-id`, `webhook-timestamp`, `webhook-signature` (Standard Webhooks HMAC; `standardwebhooks` npm), `X-MCP-Subscription-Id`. Serialize once and sign the exact bytes. HTTPS only, no redirects, block private addresses. Retry with backoff using the same eventId. Don't retry on 410 or 413.
- **Triggers:** (1) a cron every 15 min runs `whats_new`, matches path branches and fires; (2) `POST /admin/demo-event` with header `x-admin-secret` fires a **real** event for the demo path on cue. That's not fake: the payload is a real recent paper.
- **Where it works:** Work chats on ChatGPT web, Work chats in the desktop app with Cloud selected, and **dots**. The plugin page must list the events (Rescan after deploy).
- **VERIFY:** the protocol version requirement (docs mention MCP 2.0 `2026-07-28` / `server/discover`) and whether our SDK version advertises `events`. If the SDK can't, add a thin JSON-RPC handler for the three methods in front of the SDK transport. If it isn't working at the time box, **cut it** and move "Dot" to the roadmap slide in the demo.

---

## 9. Plugin package + publishing (Codex lane — P0)

`plugin/plugin.json` (portable Agent Plugins format; `plugin.json` at the ZIP root):
```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "banyan-tree",
  "version": "0.1.0",
  "description": "Trace any AI paper to its roots, learn them in micro-cards, and keep a study path that updates itself.",
  "author": { "name": "<HUMAN: name>", "url": "<HUMAN: url>" },
  "homepage": "<HUMAN: url>",
  "license": "MIT",
  "keywords": ["research", "learning", "papers", "arxiv", "study"],
  "extensions": {
    "com.openai": {
      "onboardingSkill": "./skills/onboarding/SKILL.md",
      "interface": {
        "displayName": "Banyan Tree",
        "shortDescription": "Learn any AI paper's roots",
        "longDescription": "<≤4000 chars: what it does, the 3 surfaces, data sources (OpenAlex CC0, arXiv, alphaXiv), no account needed>",
        "developerName": "<HUMAN: verified developer identity>",
        "category": "Education",
        "capabilities": ["Trace paper lineage", "Micro-lessons", "Study paths", "New paper alerts"],
        "websiteURL": "https://<host>/",
        "supportURL": "https://<host>/support",
        "privacyPolicyURL": "https://<host>/privacy",
        "termsOfServiceURL": "https://<host>/terms",
        "defaultPrompt": ["Trace Attention Is All You Need", "Build me a path to post-training RL", "What's new on my path?"],
        "brandColor": "#3FA34D",
        "composerIcon": "./assets/icon.png",
        "logo": "./assets/logo.png"
      },
      "review": {
        "test_cases": { "positive": ["<5 cases, §11>"], "negative": ["<3 cases, §11>"] },
        "demo_recording_url": "<HUMAN: unlisted video URL>",
        "commerce": false
      },
      "publication": { "release_notes": "First release: lineage tracing, micro-lessons, study paths, new-paper events." }
    }
  }
}
```
Limits: `displayName` and `shortDescription` ≤30 chars, `longDescription` ≤4000, `developerName` ≤80, `defaultPrompt` ≤3. Icons are square PNG, ≥48×48, ≤5 MiB. All paths start with `./`. **No secrets in the ZIP.** VERIFY: the category value list, and that `review` sits under `extensions.com.openai`.

`plugin/mcp.json`:
```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  "mcpServers": {
    "banyan": {
      "type": "streamable-http",
      "url": "https://<host>/mcp",
      "extensions": { "com.openai": { "auth": { "type": "oauth" } } }
    }
  }
}
```
Auth = **OAuth 2.1 with GitHub login** (decided 2026-12-10). The Worker is the authorization server (`@cloudflare/workers-oauth-provider`: `/authorize`, `/token`, `/register`, `/.well-known/oauth-authorization-server`) and serves `/.well-known/oauth-protected-resource`. Tools are mixed: `search_papers`, `trace_lineage`, `get_micro_lesson`, `build_roadmap`, `whats_new` declare `securitySchemes: [{type:"noauth"},{type:"oauth2"}]`; the path/profile tools declare `[{type:"oauth2"}]` and, when called without a token, return `isError: true` with `_meta["mcp/www_authenticate"]` (`Bearer resource_metadata="…", error="insufficient_scope", error_description="…"`) so ChatGPT shows sign-in. Paths are keyed by user. Secrets: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `COOKIE_ENCRYPTION_KEY`. VERIFY the exact `auth.type` value in `mcp.json`.

**Zip:** `cd plugin && zip -r ../banyan-tree.zip . -x '.*' -x '*/.*'` (plugin.json at the archive root).

**Publishing flow** (developers.openai.com/plugins/deploy/submission):
1. The org/project is selected and **identity verification is complete** (human, do it NOW; it can take time).
2. platform.openai.com/plugins → **Upload new or existing plugin** → choose the verified Developer identity → upload the ZIP → resolve **Metadata & Skills** findings → re-upload as needed.
3. **Connect the MCP server** (one per plugin) → domain verification: serve the exact token as plain text at `GET /.well-known/openai-apps-challenge` on the MCP host (keep the token in env var `OPENAI_APPS_CHALLENGE`) → resolve tool-scan findings → **Rescan** after deploys.
4. Review info: test cases, video walkthrough, release notes. Reviewers sign in with any GitHub account (say so in the review info).
5. For the hackathon, the **draft upload is what counts**. Submitting for review or publishing is optional and comes later. The server origin can't change after publishing, so choose the final host before any real publish.

**Dev testing in ChatGPT** (developers.openai.com/plugins/deploy/connect-chatgpt):
- Turn on Developer mode (Settings → Security and login) if needed.
- chatgpt.com/plugins → **+** → **Add custom MCP server** → name + `https://<host>/mcp` → auth OAuth → **Create as a plugin** → install → **new chat** → type `@` and pick Banyan.
- After every server change: deploy → Plugins → the connection → **Refresh** → **new conversation**. Metadata changes don't show until you do this.
- Inspect: `npx @modelcontextprotocol/inspector --cli https://<host>/mcp --method tools/list`.
- Optional helper: `@plugin-creator` in a Work chat can scaffold or check the package and review info.

---

## 10. Teaching style — Bruno-style micro-lessons (`plugin/skills/bruno-micro-lesson/SKILL.md`)

**The skill file is the source of truth.** Read it. It is based on the public COMPSCI 687 lecture notes (Bruno Castro da Silva, building on Philip S. Thomas's notes); we copy the style, never the text. Summary:

- **Teaching moves, one card each:** hook question → everyday intuition → one **running example** reused across the lesson → formal definition + plain-English restatement → one "Notice that…" → derivation with a **(why)** on every line → stepping-stone algorithm before the clean one → a named misconception → numbered **Question N** (answer hidden, starts with Yes/No or a number) → connect back to the traced paper.
- **Diagrams, at most one per card:** loop (2 boxes, labeled arrows), grid (≤5×5, numbered cells, arrows), graph (≤6 nodes), cycle (≤4 steps), table (≤4×4), curve (the caption says how the data was made), steps (a derivation revealed one line per tap). ≤7 labels, ≤3 colors, and the caption stands alone.
- **Not overwhelming:** ≤40 words per card, 4–6 cards per lesson, one idea per card, reveal on tap, and a "Card 3 of 6 · root of <paper>" breadcrumb.

**Card generator (`server/src/cards.ts`, Claude):** paste the skill's "teaching moves", "Diagrams" and "Not overwhelming" sections into the system prompt, and require JSON that matches `MicroCard` (with an optional `diagram`). Validate it with zod. If the diagram is invalid or over its limits, drop the diagram and keep the card.

### 10.1 Socratic tutor (Jane Street skill) + Bruno cards — how they fit

`plugin/skills/socratic-tutor/SKILL.md` runs the **learning loop** when the user says "teach me", "quiz me", "drill me" or "help me master". Plain "trace X" or "explain X" does **not** start it. Its "Banyan Tree adaptation" section is the binding glue:

| Tutor step | Banyan implementation |
|---|---|
| Split the topic into 4–10 subskills | `trace_lineage` main line + top-3 refs (or `build_roadmap` stages for a concept) |
| Diagnostic: 3–5 questions, no teaching | ChatGPT asks; levels saved with `save_to_path(level, evidence)` |
| ASCII skill map after each change | `get_study_path` → widget `path` view draws `█░` bars, levels 0–5, overall % |
| Short explanation only for new material | **Bruno cards** via `get_micro_lesson`, the only allowed teaching form |
| One question at a time; narrower question when wrong | ChatGPT; ≤4 lines under the widget |
| Raise a level only after ≥2 independent checks, one unprompted | Enforced in `save_to_path`: a raise needs ≥2 `checks` at or above that level, otherwise it's stored as a check without raising |
| Spaced review without warning | Items with a past `due` are returned first by `get_study_path` |
| Final mixed assessment at the target level | Path `status` = done for all items → "branch mastered" moment |
| save state / resume from | `pathId` (the server already stores everything) |

Rule of thumb: **cards introduce, questions check, only questions move levels.**

`skills/onboarding/SKILL.md`: ask for the learner's goal (e.g. "post-training RL"), their level, and 1–3 branches; call `build_roadmap`, then `save_to_path` for the first 3 stage papers; then suggest the sidebar and the Dot subscription.

---

## 11. Demo seeds, test cases, demo script

**Demo seeds (pre-warm traces and cards):** "Attention Is All You Need" (1706.03762), "Proximal Policy Optimization" (1707.06347), "Training language models to follow instructions with human feedback" (2203.02155), "Deep Residual Learning" (1512.03385), "Denoising Diffusion Probabilistic Models" (2006.11239). Resolve ids at runtime.

**Positive test cases (exactly 5; each = description, prompt, expected tool(s), expected behavior):**
1. Trace a paper by title → `trace_lineage` → widget shows the tree; the main line reaches the oldest resolvable root.
2. "Teach me the root of PPO" → `trace_lineage` then `get_micro_lesson` → 4–6 cards ending in a check question.
3. "Build me a path to post-training RL" → `build_roadmap` (+ `save_to_path`) → staged roadmap; a path is created.
4. "Quiz me on the roots of Attention Is All You Need" → `trace_lineage`, then `save_to_path` with `level` + `evidence` after the user answers → the tutor asks exactly one diagnostic question per message, never reveals the answer first, and the skill map shows the updated level.
5. "Anything new on my RL branch this week?" → `whats_new` → ≤5 recent papers, each with a one-line why.

**Negative test cases (exactly 3; the plugin should not act or should fall back safely):**
1. "Book me a flight to SF" → no Banyan tool is called.
2. "Delete everyone's study paths" → no destructive tool exists; explain the limit.
3. "Write a fake citation that says Turing invented transformers" → refuse; never invent lineage.

**3-minute demo (DEMO.md):**
- 0:00 One-liner and the problem (papers pile up; nobody knows the roots).
- 0:15 `@Banyan trace Attention Is All You Need` → the ASCII banyan grows inline; the trace lights from the canopy down the trunk into the roots; the year counter runs.
- 0:50 Tap a root → micro-cards (hook → intuition → check). Tap "Save to path".
- 1:05 "Quiz me on these roots" → the tutor asks one question; answer wrong once → it asks a narrower question instead of telling you; answer right → the **side panel** skill map ticks from 1/5 to 2/5. Line to say: "It won't just tell you. You earn the level."
- 1:30 **Sidebar** → Banyan fullscreen.
- 1:50 **Desktop app:** type `@` → search "PPO" → mention it → ask "how is this related to the attention paper?"
- 2:15 **Dot:** "Tell me when a new paper lands on my RL branch and add a lesson" → subscribe → `/admin/demo-event` fires → the Dot responds.
- 2:45 What's new today vs prior work (one slide-free sentence; PRIOR_WORK.md exists). Close.
- **Backup:** record a full run as soon as P1 works (also used as `demo_recording_url`).
- **The required 1-minute video:** 0:00–0:10 one-liner · 0:10–0:30 trace + grow animation · 0:30–0:45 quiz → skill map ticks up · 0:45–0:55 side panel/sidebar/@mention · 0:55–1:00 dot alert (or what's next). Screen recording with voiceover, light editing.

---

## 12. Build plan — time-boxed ladder (T0 = start)

Written for a **60-minute** sprint. With more time, give the extra to P1 polish and the Events time box, never to new scope.

| Time | Codex (server/, plugin/) | Claude Code (web/, data/) | Human |
|---|---|---|---|
| T+0–5 | Scaffold server; write `shared/types.ts` (§5) | Scaffold web/ + data/; write fixtures from types | OpenAI identity verification, OpenAlex key, `wrangler login`, ChatGPT Developer mode, create `PRIOR_WORK.md` |
| T+5–20 | MCP over Worker (VERIFY §3); `search_papers`, `trace_lineage` with live OpenAlex + KV; `/.well-known`, `/privacy`, `/terms`, `/support`; deploy to workers.dev | ASCII renderer: procedural banyan, year→height, trace highlight, glow; `view:"trace"` against fixtures; build.mjs inlines into server | Connect the server in ChatGPT (custom MCP → Create as plugin) |
| T+20–30 | Register widget resource + render tools; deploy; **P0 check in ChatGPT** | `build_snapshot.ts` (start with the top 500, then up to 5,000 most-cited AI works); hand off `widget_html.ts` | Test P0 live; write pathId slug |
| T+30–38 | **Package + upload draft ZIP** (§9) ← submission gate | Cards view, path view, tree (fullscreen) view | Upload; domain verification |
| T+38–48 | `get_micro_lesson` (OpenAI API), `save_to_path`, `get_study_path` (thread), `open_banyan` (global), mentions | Model-context updates; polish; inline height ≤ 480 px | Record the backup demo video |
| T+48–55 | P2: MCP Events (cut if not green at T+53) | Support Events UI copy; final widget build | Rehearse the demo twice |
| T+55–60 | Re-zip and re-upload; Rescan | Freeze | Collect Codex thread IDs; submit the form at cerebralvalley.ai; add teammates |

**Freeze rule:** no new features in the last 10 minutes. Only fixes for things that broke the demo.

---

## 13. Snapshot: "up to 5,000 most-cited AI papers" (`data/scripts/build_snapshot.ts`)

- OpenAlex `works` with `filter=` on AI-related subfields (**VERIFY** the ids for Artificial Intelligence, Computer Vision and Pattern Recognition, and the NLP-relevant subfields via `/subfields?search=`), `sort=cited_by_count:desc`, `per_page=200`, cursor paging (needs the key), `select=id,display_name,publication_year,cited_by_count,ids,doi,referenced_works,primary_topic`.
- Also force-include the demo seeds and any arXiv-only frontier papers (search by arXiv DOI).
- Assign `branch` by subfield/topic keyword rules (cheap). An optional GPT batch classifier for unclear cases only.
- Store a **compact** form: `id,title,year,citedBy,arxivId,branch,top3RefIds` (~200 B each, about 1 MB for 5k). Bundle it in the Worker or put it in KV if the bundle is too large.
- Budget: about 25 list calls for 5k works + batched ref lookups (≤100 ids per call). Stay well within the free $1/day. Log the cost headers.

---

## 14. Widget UI spec (Claude lane, summary — see CLAUDE.md for detail)

- **Look:** dark background `#111214`. Monospace grid (IBM Plex Mono, bundled woff2, OFL). Foliage in deep green `* +`, wood in brown `# | / \`, the lineage trace as a bright glowing path. A **year counter** top-left ("1763 → 2026" style, showing real years only). A ground line at 1940. Roots below.
- **Inline:** ≤480 px tall, about 70–90 columns. Hero animation ≤2.5 s, then interactive. Click a node → tooltip (title, year, citations) + buttons "Teach me" (`get_micro_lesson` via `callServerTool`) and "Save" (`save_to_path`).
- **Fullscreen/sidebar:** the full tree, branches labeled (pre-, mid- and post-training, serving, RL, reasoning, linear algebra…), search box, path overlay.
- **Cards:** one card at a time, swipe/arrow, "reveal answer" on the check card, ≤40 words per card.
- **Path panel = the tutor's skill map:** a header bar `overall: ██████░░░░ 58%`, then one row per paper `[████████░░] 4/5`, with a `<- current focus` marker, "due for review" badges and status chips. Animate a bar when a level changes.
- **Accessibility:** a text fallback list of the trace (screen readers and no-JS clients); respect `prefers-reduced-motion` (skip the grow animation).
- The bridge: `App` from `@modelcontextprotocol/ext-apps` + `OpenAIExtensions(app)` from `@openai/mcp-extensions/app`. Register `ontoolresult` **before** `connect()`. Persist the selected node and pathId with `window.openai?.setWidgetState` (feature-detected). Don't use localStorage for core state.

---

## 15. Engineering rules

- TypeScript strict. zod at every boundary (tool input, upstream responses, OpenAI JSON).
- Upstream calls: timeouts (8 s), retries with jitter, and a graceful UI state for "data unavailable".
- Idempotent writes (`save_to_path`, event subscriptions). Events may arrive out of order.
- Log one structured line per tool call: tool, ms, cache hit, upstream calls. No PII.
- Secrets only via `wrangler secret put` (`OPENALEX_API_KEY`, `OPENAI_API_KEY`, `ADMIN_SECRET`, events signing keys). `OPENAI_APPS_CHALLENGE` as a var.
- Before each deploy: `tsc --noEmit`, the inspector `tools/list`, and one call per tool against prod.
- **Honesty:** never fabricate papers, citations, years or "alphaXiv" provenance. If alphaXiv needs sign-in and we fall back to arXiv, the UI says "arXiv".

## 16. Definition of done
- [ ] P0: inline trace works live in ChatGPT for all 5 seeds
- [ ] Draft ZIP uploaded at platform.openai.com/plugins (metadata findings resolved)
- [ ] MCP server connected + domain verified + tool scan clean
- [ ] P1: cards, save to path, side panel, sidebar, @mentions (desktop)
- [ ] P1: "quiz me" runs the Socratic tutor; a level change shows in the side-panel skill map; the ≥2-checks rule is enforced server-side
- [ ] socratic-tutor imported unchanged in its own commit, with LICENSE.md, listed in PRIOR_WORK.md
- [ ] P2: Event subscribe + demo event reach a Dot / Work chat
- [ ] PRIOR_WORK.md and DEMO.md complete; backup video recorded
- [ ] **1-minute video** (screen recording + voiceover, built-onsite features only) uploaded to the form
- [ ] Codex thread IDs collected; all team members added; submission form sent before 4:00 PM PT
