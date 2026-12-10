# Banyan Tree — tree of intelligence

A ChatGPT plugin (MCP App) that traces how AI papers descend from each other and draws the lineage as an animated ASCII banyan tree: roots 1760–1940, trunk 1940–2010, canopy 2010–now.

## Who owns what

| Path | Owner | What |
|---|---|---|
| `AGENTS.md` | both | Source of truth: product, rules, contract, publishing |
| `shared/types.ts` | both (change by agreement) | The contract between widget and server |
| `server/` | Claude Code | MCP server, OAuth, learner profile |
| `plugin/` | Codex | Plugin manifest and skills |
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

## Test the plugin

The server needs a public HTTPS URL ending in `/mcp` (deployed Worker, or a tunnel to a local server). Docs: [plugins.md](https://developers.openai.com/plugins/build/plugins.md), [connect-chatgpt.md](https://developers.openai.com/plugins/deploy/connect-chatgpt.md).

**1. Server only: check the tools**
```sh
npx @modelcontextprotocol/inspector@latest --cli https://<host>/mcp --method tools/list
```

**2. Codex: tools + skills** (widgets are ChatGPT-only; the docs don't say Codex renders them)
```sh
codex mcp add banyan --url https://<host>/mcp   # just the server; check with: codex mcp list
```
Whole plugin (server + skills): add `.agents/plugins/marketplace.json` at the repo root:
```json
{ "plugins": [{ "name": "banyan-tree",
  "source": { "source": "local", "path": "./plugin" },
  "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
  "category": "Education" }] }
```
then `codex plugin marketplace add .`, run `codex`, type `/plugins`, install Banyan Tree, and start a new session. After edits, run `codex plugin marketplace upgrade` and start a new session. Not yet tested: the exact marketplace file shape and the argument to `marketplace add`. Check them against the docs on first use.

**3. ChatGPT: the real thing (widget, sidebar, side panel)**
1. chatgpt.com/plugins → **+** → **Add custom MCP server** → name, `https://<host>/mcp`, auth **none** → accept the warning → **Create as a plugin** → install.
2. New conversation → type `@` → pick Banyan → "Trace Attention Is All You Need".
3. After every server or widget change: deploy → open the connection → **Refresh** → start a **new** conversation.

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
