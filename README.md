# Banyan Tree — tree of intelligence

A ChatGPT plugin (MCP App) that traces how AI papers descend from each other and draws the lineage as an animated ASCII banyan tree: roots 1760–1940, trunk 1940–2010, canopy 2010–now.

## Who owns what

| Path | Owner | What |
|---|---|---|
| `AGENTS.md` | both | Source of truth: product, rules, contract, publishing |
| `shared/types.ts` | both (change by agreement) | The contract between widget and server |
| `server/`, `plugin/` | Codex | MCP server and plugin manifest |
| `web/`, `data/` | Claude Code | Widget (ASCII tree, views) and OpenAlex snapshot scripts |
| `server/src/widget_html.ts` | generated | Written by `web/build.mjs`; don't edit by hand |

Lane details: [`CLAUDE.md`](CLAUDE.md) for Claude Code; [`AGENTS.md`](AGENTS.md) for everything else.

## Setup

Requires Node 24+ (the tests run TypeScript directly).

```sh
git clone https://github.com/lonexreb/tree-of-intelligence.git
cd tree-of-intelligence/web
npm install
npm test          # tree renders deterministically; prints the ASCII banyan
npm run build     # writes server/src/widget_html.ts and web/dist/index.html
```

Preview the widget: `cd web/dist && python3 -m http.server 5173`, then open http://127.0.0.1:5173/.

The snapshot script reads `OPENALEX_API_KEY` from the environment. Never commit keys; `.env*` is gitignored.

## Status

- [x] ASCII engine: deterministic procedural banyan + canvas grid (`web/src/ascii/`)
- [x] Single-file widget build, no network requests (`web/build.mjs`)
- [ ] `shared/types.ts` contract
- [ ] Bridge, trace view, cards/roadmap/path/tree views
- [ ] OpenAlex snapshot (`data/`)

## Rules that disqualify (hackathon)

- Imported prior code goes in its own `prior-work: …` commit first and is listed in `PRIOR_WORK.md`.
- No banyan photograph without a confirmed license; the tree is procedural.
- Widget makes no network requests: font and code are inlined.
- Claude Code commit prefixes: `web:`, `data:`, `prior-work:`, `docs:`.
