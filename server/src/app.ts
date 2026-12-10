import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { PANEL_URI } from "../../shared/types.ts";
import { WIDGET_HTML } from "./widget_html.ts";
import { getWorkspace } from "./workspace.ts";

export function createServer() {
  const server = new McpServer({ name: "tree-of-intelligence", version: "0.1.0" });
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
  // Teammate: register research tools here. Keep the entrypoint and resource stable.
  return server;
}
