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
  document.querySelectorAll<HTMLAnchorElement>("nav a").forEach(link => {
    if (new URL(link.href).searchParams.get("fixture") === fixtureName) link.setAttribute("aria-current", "page");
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
  frame.srcdoc = html;
}
void start().catch(error => { document.querySelector("#host-status")!.textContent = `Connection failed: ${error.message}`; });
