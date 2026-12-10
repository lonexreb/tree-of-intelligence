import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";
import type { PanelPayload } from "../../shared/types.ts";
import { parsePanelPayload } from "./payload";

export function createBridge(onPayload: (payload: PanelPayload) => void, onStatus: (status: string) => void) {
  const app = new App({ name: "Tree of Intelligence", version: "0.1.0" }, { availableDisplayModes: ["fullscreen"] });
  const extensions = new OpenAIExtensions(app);
  let query: string | undefined;
  app.ontoolinput = input => { query = typeof input.arguments?.paper === "string" ? input.arguments.paper : undefined; };
  const receive = (result: { isError?: boolean; structuredContent?: unknown }) => {
    if (result.isError) throw new Error("Workspace request failed. Try again.");
    onPayload(parsePanelPayload(result.structuredContent));
  };
  const styles = () => {
    const context = app.getHostContext();
    if (context?.theme) applyDocumentTheme(context.theme);
    if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
    const inset = context?.safeAreaInsets;
    if (inset) document.body.style.padding = `${inset.top}px ${inset.right}px ${inset.bottom}px ${inset.left}px`;
  };
  app.ontoolresult = result => { try { receive(result); } catch (error) { onStatus((error as Error).message); } };
  app.onclose = () => onStatus("Disconnected");
  app.addEventListener("hostcontextchanged", styles);
  return {
    app, extensions,
    get query() { return query; },
    async call(name: string, args: Record<string, unknown>) {
      const result = await app.callServerTool({ name, arguments: args }, { timeout: 10000 });
      if (result.isError) throw new Error(result.content?.filter(c => c.type === "text").map(c => c.text).join(" ") || "Tool failed");
      const data = result.structuredContent;
      if (data && "view" in data) {
        query = typeof args.paper === "string" ? args.paper : undefined;
        receive(result);
      }
      return data;
    },
    async connect() {
      if (window.parent === window) throw new Error("Open this workspace from an MCP host.");
      await app.connect();
      styles();
      onStatus("Connected");
    },
    async refresh() {
      receive(await app.callServerTool({ name: "get_workspace", arguments: {} }, { timeout: 10000 }));
    },
    close() { return app.close(); },
  };
}
export type WorkspaceBridge = ReturnType<typeof createBridge>;
