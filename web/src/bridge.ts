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
  let lessonPaperId: string | undefined;
  let hostGeneration = 0;
  let nextRequest = 0;
  let latestRenderedRequest = 0;
  const isCurrent = (request: number, host: number) =>
    host === hostGeneration && request >= latestRenderedRequest;
  app.ontoolinput = input => { query = typeof input.arguments?.paper === "string" ? input.arguments.paper : undefined; };
  const receive = (result: { isError?: boolean; structuredContent?: unknown }) => {
    if (result.isError) throw new Error("Workspace request failed. Try again.");
    const payload = parsePanelPayload(result.structuredContent);
    demoView = payload.view !== "empty" && payload.demo ? payload.view : undefined;
    lessonPaperId = payload.view === "cards" && !payload.demo && payload.lesson.reading ? payload.lesson.paper.id : undefined;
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
    // Host-authored lesson briefs contain text only; they are not render payloads.
    if (!result.isError && result.structuredContent === undefined) return;
    try { receive(result); hostGeneration += 1; }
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
        result = await app.callServerTool({ name, arguments: args }, { timeout: ["get_micro_lesson", "start_lesson_video", "get_lesson_video"].includes(name) ? 60000 : 10000 });
      } catch (error) {
        if (!isCurrent(started, host) && (name === "open_demo_view" || name === "get_workspace")) return;
        throw error;
      }
      // A newer host result wins over an in-flight local demo request.
      if (!isCurrent(started, host) && (name === "open_demo_view" || name === "get_workspace")) return;
      if (result.isError) {
        const error = new Error(result.content?.filter(c => c.type === "text").map(c => c.text).join(" ") || "Tool failed");
        throw error;
      }
      const data = result.structuredContent;
      if (data && "view" in data && isCurrent(started, host)) {
        query = typeof args.paper === "string" ? args.paper : undefined;
        receive(result);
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
        : lessonPaperId ? { name: "get_micro_lesson", arguments: { paperId: lessonPaperId } }
        : { name: "get_workspace", arguments: {} };
      try {
        const result = await app.callServerTool(request, { timeout: 10000 });
        if (isCurrent(started, host)) {
          receive(result);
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
