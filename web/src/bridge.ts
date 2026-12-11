import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";
import type { PanelPayload } from "../../shared/types.ts";
import { parsePanelPayload } from "./payload";
import type { DemoView } from "../../shared/demo.ts";

export function createBridge(onPayload: (payload: PanelPayload) => void, onStatus: (status: string) => void) {
  const app = new App({ name: "Tree of Intelligence", version: "0.1.2" }, { availableDisplayModes: ["fullscreen"] });
  const extensions = new OpenAIExtensions(app);
  let query: string | undefined;
  let demoView: DemoView | undefined;
  let traceArgs: Record<string, unknown> | undefined;
  let hostArgs: Record<string, unknown> | undefined;
  let hostGeneration = 0;
  let nextRequest = 0;
  let latestRenderedRequest = 0;
  const isCurrent = (request: number, host: number) =>
    host === hostGeneration && request >= latestRenderedRequest;
  app.ontoolinput = input => { hostArgs = input.arguments; };
  const receive = (result: { isError?: boolean; structuredContent?: unknown }, args?: Record<string, unknown>) => {
    if (result.isError) throw new Error("Workspace request failed. Try again.");
    const payload = parsePanelPayload(result.structuredContent);
    demoView = payload.view !== "empty" && payload.demo ? payload.view : undefined;
    query = typeof args?.paper === "string" ? args.paper : undefined;
    traceArgs = payload.view === "trace" && !demoView && query
      ? { paper: payload.lineage.seed, ...(typeof args?.depth === "number" ? { depth: args.depth } : {}) }
      : undefined;
    onPayload(payload);
  };
  const styles = () => {
    const context = app.getHostContext();
    if (context?.theme) applyDocumentTheme(context.theme);
    if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
    const inset = context?.safeAreaInsets;
    if (inset) document.body.style.padding = `${inset.top}px ${inset.right}px ${inset.bottom}px ${inset.left}px`;
  };
  app.ontoolresult = result => {
    try { receive(result, hostArgs); hostGeneration += 1; }
    catch (error) { onStatus((error as Error).message); }
  };
  app.onclose = () => onStatus("Disconnected");
  app.addEventListener("hostcontextchanged", styles);
  return {
    app, extensions,
    get query() { return query; },
    async call(name: string, args: Record<string, unknown>) {
      if (demoView && name !== "open_demo_view" && name !== "get_workspace") {
        throw new Error("Demo only: live research, search and saving are not connected.");
      }
      const started = ++nextRequest;
      const host = hostGeneration;
      let result;
      try {
        result = await app.callServerTool({ name, arguments: args }, { timeout: name === "trace_lineage" ? 30000 : 10000 });
      } catch (error) {
        if (!isCurrent(started, host) && (name === "open_demo_view" || name === "get_workspace")) return;
        throw error;
      }
      // A newer host result wins over an in-flight local demo request.
      if (!isCurrent(started, host) && (name === "open_demo_view" || name === "get_workspace")) return;
      if (result.isError) throw new Error(result.content?.filter(c => c.type === "text").map(c => c.text).join(" ") || "Tool failed");
      const data = result.structuredContent;
      if (data && "view" in data && isCurrent(started, host)) {
        receive(result, args);
        // Data-only calls (including card telemetry) never cancel a render.
        latestRenderedRequest = started;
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
      const started = ++nextRequest;
      const host = hostGeneration;
      const request = demoView
        ? { name: "open_demo_view", arguments: { view: demoView } }
        : traceArgs ? { name: "trace_lineage", arguments: traceArgs } : { name: "get_workspace", arguments: {} };
      const renderArgs = request.name === "trace_lineage" ? { ...request.arguments, paper: query } : undefined;
      try {
        const result = await app.callServerTool(request, { timeout: request.name === "trace_lineage" ? 30000 : 10000 });
        if (isCurrent(started, host)) {
          receive(result, renderArgs);
          latestRenderedRequest = started;
        }
      } catch (error) {
        if (isCurrent(started, host)) throw error;
      }
    },
    close() { return app.close(); },
  };
}
export type WorkspaceBridge = ReturnType<typeof createBridge>;
