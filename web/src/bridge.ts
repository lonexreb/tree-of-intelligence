import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";
import { isWorkspacePayload, type WorkspacePayload } from "../../shared/types.ts";

export function createBridge(onPayload: (payload: WorkspacePayload) => void, onStatus: (status: string) => void) {
  const app = new App({ name: "Tree of Intelligence", version: "0.1.0" }, { availableDisplayModes: ["fullscreen"] });
  const extensions = new OpenAIExtensions(app);
  const receive = (result: { isError?: boolean; structuredContent?: unknown }) => {
    if (result.isError) throw new Error("Workspace request failed. Try again.");
    if (!isWorkspacePayload(result.structuredContent)) throw new Error("Unsupported workspace payload.");
    onPayload(result.structuredContent);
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
