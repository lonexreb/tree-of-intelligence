import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { PANEL_URI } from "../../shared/types.ts";
import { WIDGET_HTML } from "./widget_html.ts";
import { getWorkspace } from "./workspace.ts";
import { getDemoView } from "./demo.ts";
import { DEMO_VIEWS, DEMO_VIEW_LABELS, DEMO_LABEL } from "../../shared/demo.ts";

// ChatGPT caches HTML by resource URI. Keep the original entrypoint alias stable,
// while every changed demo UI gets a deterministic new cache key.
const demoPanelUri = `${PANEL_URI}/demo-${createHash("sha256").update(WIDGET_HTML).digest("hex").slice(0, 12)}`;

export function createServer() {
  const server = new McpServer({ name: "tree-of-intelligence", version: "0.1.2" });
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
  server.registerTool("open_demo_view", {
    title: "Open research demo view",
    description: "Open or switch the Tree of Intelligence side panel to a labeled, fixed sample view. Use for requests to show the knowledge tree / ASCII animation (trace), learning cards (cards), a learning roadmap (roadmap), study progress / skill map (path), or paper browser / search UI (tree). These are bundled demos, not live analysis or the user's saved progress. The tree view is a search shell; search and saving are not connected. No paper/topic argument: samples cannot analyze arbitrary papers.",
    inputSchema: z.strictObject({ view: z.enum(DEMO_VIEWS).describe("trace = animated ASCII knowledge tree; cards = sample lesson; roadmap = sample learning roadmap; path = sample study progress; tree = paper browser shell") }),
    annotations: readOnly,
    _meta: { ui: { resourceUri: demoPanelUri } },
  }, async ({ view }) => ({
    content: [{ type: "text" as const, text: `${DEMO_LABEL}. Opened ${DEMO_VIEW_LABELS[view]}. These fixed samples do not represent live research or your saved progress. Search, saving and research actions are not connected.` }],
    structuredContent: { ...getDemoView(view) },
  }));
  for (const [name, uri] of [["research-panel", PANEL_URI], ["research-demo-panel", demoPanelUri]]) {
    server.registerResource(name, uri, { mimeType: "text/html;profile=mcp-app" }, async () => ({
    contents: [{ uri, mimeType: "text/html;profile=mcp-app", text: WIDGET_HTML,
      _meta: {
        ui: { csp: { connectDomains: [], resourceDomains: [] } },
        "openai/ui": { availableDisplayModes: ["fullscreen"], preferredDisplayMode: "fullscreen" },
      },
    }],
    }));
  }
  // Teammate: register research tools here. Keep the entrypoint and resource stable.
  return server;
}
