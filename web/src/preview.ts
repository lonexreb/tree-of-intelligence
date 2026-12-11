import trace from "../fixtures/trace_attention.json";
import cards from "../fixtures/cards_attention.json";
import path from "../fixtures/path_skillmap.json";
import roadmap from "../fixtures/roadmap_rl.json";
// Development MCP host: real HTTP transport + official postMessage app bridge.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
import { PANEL_URI } from "../../shared/types.ts";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
async function start() {
  const client = new Client({ name: "Local development host", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", location.href)));
  let result = CallToolResultSchema.parse(await client.callTool({ name: "open_research_panel", arguments: {} }));
  const fixtureName = new URLSearchParams(location.search).get("fixture");
  const requestedLayout = new URLSearchParams(location.search).get("layout");
  const layout = ["compact", "studio", "focus"].includes(requestedLayout ?? "") ? requestedLayout! : "compact";
  const demoView = new URLSearchParams(location.search).get("demo");
  if (demoView && ["trace", "cards", "roadmap", "path", "tree"].includes(demoView)) {
    result = CallToolResultSchema.parse(await client.callTool({ name: "open_demo_view", arguments: {view: demoView} }));
  }
  document.querySelectorAll<HTMLAnchorElement>(".preview-layouts a").forEach(link => {
    const candidate = link.dataset.layout!;
    const url = new URL(location.href); url.searchParams.set("layout", candidate);
    link.href = url.href;
    if (candidate === layout) link.setAttribute("aria-current", "page");
  });
  const fixtures: Record<string, unknown> = {trace, cards, path, roadmap, tree:{view:"tree"}};
  const fixture = fixtureName ? fixtures[fixtureName] : undefined;
  if (fixture) result = CallToolResultSchema.parse({content:[{type:"text",text:"Development fixture — not live research data"}],structuredContent:fixture});
  const adam = !fixture && new URLSearchParams(location.search).get("lesson") === "adam";
  if (adam) result = CallToolResultSchema.parse(await client.callTool({ name: "get_micro_lesson", arguments: { paperId: "W2964121744" } }));
  const resource = await client.readResource({ uri: PANEL_URI });
  const html = resource.contents.find(item => "text" in item)?.text;
  if (typeof html !== "string") throw new Error("Missing widget resource");
  const frame = document.querySelector("iframe")!;
  const bridge = new AppBridge(client, { name: "Local development host", version: "0.1.0" }, { serverTools: {} }, { hostContext: { theme: "light", displayMode: "fullscreen", availableDisplayModes: ["fullscreen"] } });
  bridge.oninitialized = async () => {
    await bridge.sendToolInput({ arguments: fixtureName === "trace" ? {paper:"Attention Is All You Need"} : {} });
    await bridge.sendToolResult(result);
    document.querySelector("#host-status")!.textContent = `MCP connected · local test host (not ChatGPT)${fixture ? " · Sample fixture: " + fixtureName + " (not live data)" : adam ? " · Adam curated full-paper lesson (real tool)" : ""}`;
  };
  await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
  frame.srcdoc = html.replace('<html lang="en">', `<html lang="en" data-workbench="${layout}" data-preview="true"${fixture ? ` data-fixture="${fixtureName}"` : ""}>`);
}
void start().catch(error => { document.querySelector("#host-status")!.textContent = `Connection failed: ${error.message}`; });
