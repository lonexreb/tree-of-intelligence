import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { PANEL_URI } from "../../shared/types.ts";
import { WIDGET_HTML } from "./widget_html.ts";
import { getWorkspace } from "./workspace.ts";
import { Papers, memoryStore, type Store } from "./papers.ts";
import { trace } from "./lineage.ts";

/** What a server instance needs; the Worker passes KV + secrets, local Node gets in-memory defaults. */
export interface Deps { store: Store; openalexKey?: string; userId?: string }
const localStore = memoryStore();
const env = (k: string) => (globalThis as any).process?.env?.[k] as string | undefined;

export function createServer(deps: Deps = { store: localStore, openalexKey: env("OPENALEX_API_KEY") }) {
  const server = new McpServer({ name: "tree-of-intelligence", version: "0.1.0" });
  const papers = new Papers(deps.store, deps.openalexKey);
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const result = async () => ({
    content: [{ type: "text" as const, text: "Tree of Intelligence workspace is ready. No research content has been added." }],
    structuredContent: { ...await getWorkspace() },
  });
  server.registerTool("open_research_panel", {
    title: "Tree of Intelligence",
    description: "Open the Tree of Intelligence research workspace. The starter workspace is empty.",
    inputSchema: z.strictObject({}), annotations: readOnly,
    _meta: { ui: { resourceUri: PANEL_URI }, "openai/ui": { entrypoints: [{ type: "thread" }] } },
  }, result);
  server.registerTool("get_workspace", {
    title: "Refresh workspace", description: "Read the current workspace payload.",
    inputSchema: z.strictObject({}), annotations: readOnly,
  }, result);
  server.registerResource("research-panel", PANEL_URI, { mimeType: "text/html;profile=mcp-app" }, async () => ({
    contents: [{ uri: PANEL_URI, mimeType: "text/html;profile=mcp-app", text: WIDGET_HTML,
      _meta: {
        ui: { csp: { connectDomains: [], resourceDomains: [] } },
        "openai/ui": { availableDisplayModes: ["fullscreen"], preferredDisplayMode: "fullscreen" },
      },
    }],
  }));
  // Research tools. Signed-out users may call these (noauth); signed-in users get their levels too.
  const open = { securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["paths"] }] };
  const fail = (text: string) => ({ isError: true, content: [{ type: "text" as const, text }] });
  const learnerContext = z.string().max(300).optional()
    .describe("Optional. One or two lines you already know about this learner (background, goal, pace) from the conversation or memory. Never include private details.");

  server.registerTool("search_papers", {
    title: "Search papers",
    description: "Use this when the user wants to find an AI paper by title, topic, arXiv id or DOI. Returns up to 10 papers, most-cited first.",
    inputSchema: z.strictObject({ query: z.string().min(1), limit: z.number().int().min(1).max(10).optional() }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    _meta: open,
  }, async ({ query, limit }) => {
    try {
      const found = await papers.search(query, limit ?? 5);
      return {
        content: [{ type: "text" as const, text: found.length ? found.map((p) => `${p.title} (${p.year}) id=${p.id}`).join("\n") : "No papers found. Try the arXiv id." }],
        structuredContent: { papers: found },
      };
    } catch (e) { console.error("[search_papers]", e); return fail("Paper search is unavailable right now. Try again shortly."); }
  });

  server.registerTool("trace_lineage", {
    title: "Trace lineage",
    description: "Use this when the user names an AI paper and wants to see where it came from. Traces its most-cited references back toward the oldest roots and draws them on the Banyan tree.",
    inputSchema: z.strictObject({ paper: z.string().min(1).describe("Title, arXiv id, DOI or OpenAlex id"), depth: z.number().int().min(1).max(14).optional(), learnerContext }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    _meta: { ...open, ui: { resourceUri: PANEL_URI }, "openai/toolInvocation/invoking": "Tracing roots…", "openai/toolInvocation/invoked": "Roots traced." },
  }, async ({ paper, depth }) => {
    let seed;
    try { seed = await papers.resolve(paper); } catch (e) { console.error("[trace_lineage] resolve", e); return fail("Paper lookup is unavailable right now. Try again shortly."); }
    if (!seed) return fail(`No paper matched "${paper}". Try its arXiv id or exact title.`);
    try {
      const lineage = await trace(papers, seed, { beam: 3, fullDepth: 2, maxDepth: depth ?? 14, maxNodes: 60, yearFloor: 1760 });
      const byId = new Map(lineage.nodes.map((p) => [p.id, p]));
      const oldest = byId.get(lineage.mainLine[lineage.mainLine.length - 1])!;
      const why = { "no-references": "the data has no older references", "year-floor": "it reached the year floor", "max-depth": "it reached the depth limit", "max-nodes": "it reached the node limit" }[lineage.stoppedBecause];
      return {
        content: [{ type: "text" as const, text: `Traced "${seed.paper.title}" (${seed.paper.year}) back to "${oldest.title}" (${oldest.year}) across ${lineage.nodes.length} papers. Stopped because ${why}.` }],
        structuredContent: { view: "trace", lineage },
      };
    } catch (e) { console.error("[trace_lineage]", e); return fail("The trace failed partway. Try again, or trace one of its references."); }
  });
  return server;
}
