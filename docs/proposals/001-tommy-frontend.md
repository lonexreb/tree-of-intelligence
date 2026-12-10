# Proposal v1: Tree of Intelligence research side panel

Status: **Proposed; implementation approval pending.** Planning records and the `tommy-frontend` branch were requested by Tommy. Publishing this proposal and its planning Issues does not approve the unimplemented design.

Repository: `lonexreb/tree-of-intelligence`

Baseline: `609887876bf8e61b936390f57418a3026f0acf7f`

Reviewed: December 10, 2026 (America/Los_Angeles)

Frontend branch: `tommy-frontend`

## Outcome and confirmed decisions

Tree of Intelligence helps a researcher understand how a paper connects to earlier work without leaving a ChatGPT conversation. Its knowledge tree uses the existing procedural ASCII banyan as a visual foundation.

Confirmed by Tommy:

- Tommy owns the MCP App frontend; the teammate owns backend features.
- The first demonstration uses a **conversation side panel**. A sidebar app is a later extension.
- Keep the existing repository and establish the `tommy-frontend` branch.
- Write the proposal and task Issues in English before implementation.

Proposed P0 workflow: **open the panel → find a paper → inspect its citation lineage → select an ancestor → ask ChatGPT about that selection with source context**. The graph and citations must make the result checkable. Selecting a different node should visibly change both the inspector and the context supplied to ChatGPT.

Example: “Show me the research behind Attention Is All You Need.” A researcher selects a returned paper, examines cited predecessors, then adds a question about a chosen predecessor to the current chat draft. ChatGPT can use the plugin's read tools to retrieve supporting details.

## What the repository actually contains

| Area | Observed behavior at baseline | Consequence |
| --- | --- | --- |
| `web/src/ascii/tree.ts` | Seeded procedural tree; limbs, roots, foliage and aerial roots | Reuse the renderer; it does not yet represent papers or citation edges. |
| `web/src/ascii/grid.ts` | Canvas character grid with dirty-cell redraw and glow | Reuse for display; add layout, selection and resizing separately. |
| `web/src/main.tsx` | Paints one tree after font load; no tools or interactions | Build a host-connected shell, not a second standalone website. |
| Sizing | Minimum 48 columns × 9px = 432px; measured only on mount | Narrow panels can overflow; respond to resize and host context. |
| Accessibility | Canvas hidden from assistive tech; static “No lineage loaded” text | Add actual accessible paper/edge content and keyboard selection. |
| `web/build.mjs` | Inlines React, JavaScript and font; writes HTML and generated TS | Preserve artifact handoff; adapt CSS bundling for host styles and sizing per presentation. |
| Generated HTML CSS | Global 480px maximum height with overflow hidden | Keep that limit only for a future compact inline result, not the side panel. |
| `web/package.json` | React 19, esbuild; one procedural-tree test | No MCP Apps SDK, Extensions SDK, typecheck, dev harness or integration tests yet. |
| `server/` | Only generated `server/src/widget_html.ts` | No runnable MCP server, tool handlers, transport or resource registration. |
| Product/backend contracts | `shared/types.ts`, `data/`, `plugin/` absent | Define an agreed contract before wiring real results. |
| Project instructions | README/CLAUDE reference an absent tracked `AGENTS.md`; ownership is assigned to coding tools | Reconcile documentation around people and paths in the contract task. |
| GitHub | No Issues or PRs; only `main` at inspection | Create one proposal record and bounded planning tasks without duplicating work. |

Baseline verification on Node v24.4.1: `cd web && npm test` passes; `npm ci --ignore-scripts --no-audit --no-fund` and `npm run build` succeed. The build reports 243 KB of self-contained HTML; its exported `WIDGET_HTML` matches `web/dist/index.html`. These checks verify the existing renderer/build, not UI correctness or ChatGPT integration. No live host integration has been verified.

## Hackathon alignment

The [official guide](https://built-for-chatgpt-dec-2026.openai.chatgpt.site/guide.md), read on December 10, states:

- Submit one entry per team by **December 10, 2026, 4 p.m. Pacific**; include every team member, a one-minute onsite-build video, and project Codex/ChatGPT thread IDs.
- Directory review is encouraged, not required. A hosted server needs its HTTPS URL and authentication settings; private data requires authentication.
- Judging equally weights user value, plugin use, technical execution, and live demo/originality. The proposed interaction targets the Best Plugin Extension category by making a native selection visibly affect the research result.
- Record the starting commit, exercise missing/unclear input, cancellation and retries, and distinguish local checks from verification inside ChatGPT.

README/CLAUDE additionally prescribe prior-work commits, a prior-work inventory, licensed imagery and no widget network fetches. Keep these as **existing project constraints**. The linked guide does not establish all of them as disqualification rules; verify any additional organizer rules separately. Do not rewrite existing history to manufacture provenance. The existing procedural tree requires no banyan photograph.

## Ownership and handoff

| Owner | Responsibility / files | Deliverable to the other lane |
| --- | --- | --- |
| Tommy, frontend | `web/**`, frontend fixtures/tests, frontend planning docs | Built `WIDGET_HTML`, reproducible build command, required resource URI and tool contract, host acceptance evidence |
| Teammate, backend | `server/**` except generated HTML; `data/**`; `plugin/**`; transport, provider integrations, authentication and storage | Working MCP endpoint, tools and schemas, provenance-bearing paper/lineage results, installation details |
| Both, explicit review | `shared/**`, repository ownership docs and integration checklist | One versioned interface and fixture set; no independently invented payloads |
| Generated, frontend build | `server/src/widget_html.ts` | Produced only by `web/build.mjs`; backend imports it and never hand-edits it |

Tommy owns the frontend even when Codex is the assistant. The existing tool-based ownership labels must not redirect Tommy's UI work into the backend. Moving `data/` responsibility to the backend lane is proposed because ingestion and provider limits belong with research data services; the teammate should review the handoff.

Retain the existing repository/runtime. Do not create an unrelated Sites application or replace the teammate's hosting. Backend selects the existing-compatible HTTPS hosting or Secure MCP Tunnel; installation/deployment are separate from this planning change.

## Architecture and host contract

```mermaid
flowchart LR
  Chat[ChatGPT conversation] <--> Host[ChatGPT host / MCP Apps bridge]
  Host <--> UI[Tommy: React side panel and ASCII knowledge tree]
  Host <--> MCP[Teammate: MCP tools and UI resource]
  MCP --> Research[Paper search and bounded citation graph]
  UI -. generated HTML .-> MCP
```

The [Extensions specification](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md) defines a `thread` entrypoint for the conversation panel and a `global` entrypoint for the sidebar. These are entrypoints, not CSS layouts. The sidebar launches a full app; it does not render the tree inside the narrow navigation rail. `pip` is not a supported ChatGPT Extensions display mode in the current specification. All entrypoints use the host's `fullscreen` display mode, including a thread content tab.

P0 proposed server registration:

```json
{
  "name": "open_research_panel",
  "title": "Knowledge Tree",
  "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
  "_meta": {
    "ui": { "resourceUri": "ui://tree-of-intelligence/research-panel" },
    "openai/ui": { "entrypoints": [{ "type": "thread" }] }
  }
}
```

- Backend must accept `{}` for entrypoint launch and return a useful initial state without requiring a selected paper or a private session identifier from the client.
- Serve the generated HTML at the exact registered URI with MIME type `text/html;profile=mcp-app`. Resource content metadata advertises `availableDisplayModes: ["fullscreen"]` and `preferredDisplayMode: "fullscreen"` under `openai/ui`, plus the applicable CSP metadata.
- Each thread gets a separate app instance. UI instance isolation does not establish backend authorization or a trustworthy thread ID. P0 keeps selection/graph state local to the instance; future saved research needs an explicit authorized workspace/path model.
- UI uses `@modelcontextprotocol/ext-apps` and `@openai/mcp-extensions/app`; register result/host handlers before connecting. Pin compatible versions at implementation time using the [SDK instructions](https://github.com/openai/mcp-extensions/blob/main/typescript/README.md).
- UI tool calls travel through `app.callServerTool`; provider keys and HTTP requests stay on the backend. Apply returned tool results directly to state; do not assume UI-initiated calls emit the same notification as model-initiated calls.
- Validate unknown payloads, handle `isError`, ignore superseded responses, and show retry/disconnected states without replacing live data with unlabeled fixtures.
- Apply host themes, style variables, safe-area insets and dimensions at initialization and on change. Bundle CSS/font assets locally. Preserve the ASCII visual identity while making controls readable in both themes.
- Background selection updates use compact `structuredContent`; an explicit “Ask about this” action supplies sourced context and an editable chat draft. Feature-detect the capability needed to use `send: false`; if unavailable, present selectable/copyable text rather than silently sending a message.
- Reopening/restoration is best effort and feature-detected; P0 never stores the active conversation's selection under a global shared key. No browser cache is a source of authorization.

The [official patterns](https://github.com/openai/mcp-extensions/blob/main/docs/patterns.md) recommend separate tools per entrypoint, checking host support, native styling, and testing representative viewport sizes. Follow those patterns without adding unused Extensions.

## Proposed shared contract (to ratify in task C1)

Names below are proposals, not claims about existing backend APIs. Preserve the existing `search_papers` / `trace_lineage` names where useful.

| Tool | Input | Structured result |
| --- | --- | --- |
| `open_research_panel` | `{}` | `schemaVersion`, `view: "research"`, available curated seeds, empty/initial graph |
| `search_papers` | `query`, optional bounded `limit` | Stable IDs and paper summaries; disambiguation remains visible to the user |
| `trace_lineage` | `paperId`, optional bounded `maxDepth` / `maxNodes` | Papers, directed edges, seed ID, main-line node IDs, coverage/stop reason, source information |

Contract requirements:

- `Paper`: stable canonical ID, title, optional/nullable year, authors, source URL and source identity; absent citation counts stay unknown, not zero.
- `LineageEdge`: stable endpoints, relation type, evidence/source; define `fromPaperId` as the citing paper and `toPaperId` as the cited paper. Display direction must remain consistent even when tracing backward through time.
- Do not equate a citation with proven intellectual influence. Inferred or curated conceptual relations must carry distinct labels and evidence.
- `Lineage`: bounded nodes/edges, `seedPaperId`, optional `mainLine`, explicit truncation/termination reason and retrieval/snapshot provenance. Empty, partial, disconnected and cyclic inputs are legitimate test cases. Reject dangling IDs or show a documented partial-result policy.
- `WidgetPayload`: discriminated, versioned result shape with stable IDs. Future cards/path/roadmap payloads can be added after their backend interfaces exist.
- MCP errors: `isError: true` with actionable text; input and output schemas agree with runtime validation. Never put API credentials or private provider diagnostics in tool output.
- Fixtures: valid graph, no matches, ambiguous results, partial lineage, malformed payload, unknown year, long title, duplicate/cyclic graph, tool failure and delayed response. Real demo fixtures include source URLs; synthetic test fixtures are labeled as such.

Freeze the P0 tool names, argument schema, edge direction, payload version, resource URI and representative success/error payloads together. This lets frontend work against fixtures while backend builds independently. Contract changes require both lanes' review.

## Scope and flexibility

Fixed: side panel first; existing ASCII foundation; current repository; teammate/backend split; evidence-backed lineage; host-mediated tool access; accessible paper selection; English planning records.

Delegated to frontend: component boundaries, selected-node treatment, responsive layout, modest animation, error wording, and fixture harness design within those constraints. Avoid heavy graph libraries unless the existing renderer proves inadequate. A narrow panel may combine a compact tree with a readable list/inspector instead of shrinking text beyond usability.

P0 includes search, lineage display, selection, source inspection, contextual chat handoff, host integration, failure handling and a real ChatGPT demo. Retain the existing year-band concept when data supports it; unknown/out-of-range years need an explicit display policy rather than fabricated positions.

P1: global sidebar entrypoint and deep links; cards/teaching; saved reading paths; roadmap; a larger OpenAlex snapshot. The five views and 5,000-paper target in CLAUDE.md are not all critical-path requirements for the first demonstration. Backend and Tommy select the demo papers together; their IDs are not presently specified in the repository.

Out of P0: collaborative editing, multi-user workspace management, automated monitoring, file handlers, rich forms, mentions, new plugin skills, full-paper ingestion and broad UI redesign. P0 is read-only with respect to research records; adding writes requires explicit schemas, authorization and retry semantics before acceptance.

## Tasks and sequencing

Tracking: [proposal #1](https://github.com/lonexreb/tree-of-intelligence/issues/1). Native sub-issues: C1 [#2](https://github.com/lonexreb/tree-of-intelligence/issues/2), F1 [#3](https://github.com/lonexreb/tree-of-intelligence/issues/3), B1 [#4](https://github.com/lonexreb/tree-of-intelligence/issues/4), F2 [#5](https://github.com/lonexreb/tree-of-intelligence/issues/5), B2 [#6](https://github.com/lonexreb/tree-of-intelligence/issues/6), I1 [#7](https://github.com/lonexreb/tree-of-intelligence/issues/7), F3 [#8](https://github.com/lonexreb/tree-of-intelligence/issues/8).

| Key | Priority / owner | Bounded deliverable | Depends on |
| --- | --- | --- | --- |
| C1 | P0 / both | Reconcile ownership and freeze schemas, seed fixtures and resource contract | Proposal approval |
| F1 | P0 / Tommy | Host bridge, responsive side-panel shell, fixture/dev harness | C1 |
| B1 | P0 / teammate | MCP transport, entrypoint, HTML resource and plugin connection configuration | C1; generated artifact from F1 |
| F2 | P0 / Tommy | Interactive knowledge tree, source inspector and contextual chat handoff | C1 and F1; fixtures allow work before B2 |
| B2 | P0 / teammate | Real paper search and bounded, sourced citation lineage | C1; plugs into B1 |
| I1 | P0 / both | Real-host integration, failure verification and one-minute demo evidence | F2, B1, B2 |
| F3 | P1 / Tommy + teammate | Optional sidebar launch and selected-paper deep links | P0 acceptance and explicit prioritization |

C1 is the first shared handoff. After that, Tommy can complete F1/F2 against fixtures while the teammate completes B1/B2. Integrate the smallest real graph early, before polishing animation. If time tightens, reduce optional visuals and seed count together; do not claim a fixture-only demo as a working backend integration.

## Observable acceptance and demo

| Scenario | Expected outcome | Evidence / environment |
| --- | --- | --- |
| Fresh panel launch with `{}` | Tool/resource resolve and a useful initial view appears | MCP Inspector transcript plus actual ChatGPT thread entrypoint |
| Search by ambiguous title | User can select the intended stable ID; no silent guess | Contract fixture test and one host walkthrough |
| Trace a supported seed | Displayed papers/edges match the returned IDs; source links and stop reason are inspectable | Fixture mapping checks plus live backend response comparison |
| Select a paper using pointer or keyboard | Inspector and selected-node model context identify the same paper | UI interaction test and host observation |
| Ask about the selected node | An editable, sourced prompt targets the active conversation; unsupported capabilities fall back clearly | Real ChatGPT observation and capability-absent fixture |
| Narrow panel, resize, light/dark theme | No clipped controls; labels remain readable; selection survives resizing | Browser/host checks at 320px, 375px, 768px and wide viewport widths |
| Reduced motion and screen reader | Static final tree plus meaningful navigable paper content | Browser emulation, keyboard traversal and accessible-tree inspection |
| Missing/partial data, failed or late calls | Clear empty/error/partial state; retry works; stale result cannot overwrite newer selection | Contract and controller tests; one injected host error |
| Two conversations | Each panel maintains its own selection; no context leaks | Two-thread host check |
| Generated artifact | Built HTML matches exported `WIDGET_HTML`; no external font/script/provider requests | Build artifact check and browser network inspection |

Demo script (60 seconds): 0–10s show the research question and open the panel; 10–25s find and trace a real paper; 25–40s select a cited predecessor and inspect its source; 40–55s put that selection into chat and show a grounded follow-up; 55–60s state the reusable workflow and onsite contribution. Capture actual behavior; keep local, Inspector and ChatGPT verification separate.

Reserve time before the official 4 p.m. Pacific deadline for recording and submitting. Directory publication is not a prerequisite. The team, not this planning change, submits the entry and video.

## Risks, decisions and rollback

- **Missing authoritative contract:** C1 must reconcile absent AGENTS/shared files and the teammate's current backend work before implementation. Do not invent an existing API.
- **Host differences:** use capabilities and real ChatGPT checks; a localhost screenshot proves neither entrypoint registration nor context delivery. Work web support should not be assumed for classic ChatGPT.
- **Research coverage:** begin with a small, bounded, sourced corpus. Show missing years, partial graphs and snapshot age honestly; never synthesize unsupported ancestry to fill the banyan.
- **Generated-file conflicts:** one frontend build owns `widget_html.ts`; integrate regenerated output after source changes instead of manually merging the HTML string.
- **Pending decisions:** ratify P0 fields/tool names and seeds; confirm teammate's runtime/hosting/auth choices; confirm provenance for any imported prior code. Side-panel-first is already decided.
- **Rollback:** retain the baseline renderer and build path; land cohesive PRs. Revert the relevant frontend/registration commit together if a host integration breaks. This proposal requires no data migration.
- **Review boundary:** implementation starts after proposal approval. Use draft PRs; do not automatically merge, close Issues, deploy, publish a plugin, or submit the hackathon entry.

## HeyGen follow-up

Tommy additionally requested evaluation of HeyGen video generation, editing and motion. The [HeyGen assessment](002-heygen-research-video.md) recommends an optional source-grounded branch explainer, with HyperFrames for precise tree motion or Video Agent for a composed narrated video. This is proposed P1 scope, independent of side-panel acceptance. No paid call or working HeyGen integration is implied by the assessment.

## Sources

- [Hackathon guide](https://built-for-chatgpt-dec-2026.openai.chatgpt.site/guide.md)
- [Plugin documentation index](https://developers.openai.com/plugins/llms.txt)
- [MCP Extensions specification](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md)
- [MCP Extensions patterns](https://github.com/openai/mcp-extensions/blob/main/docs/patterns.md)
- [MCP Extensions TypeScript SDK](https://github.com/openai/mcp-extensions/blob/main/typescript/README.md)
- [Bits & Bolts registration example](https://github.com/openai/mcp-extensions/blob/main/plugins/bits-and-bolts/src/server/register.ts)
- [MCP Apps UI guide](https://developers.openai.com/plugins/build/chatgpt-ui.md)

Current formal Extensions contracts take precedence over stale repository snippets. P0 does not need forms, events or other unrelated protocol features.
