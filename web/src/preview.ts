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
  const publicHost = document.documentElement.hasAttribute("data-public-host");
  const hostName = publicHost ? "Banyan web host" : "Local development host";
  const client = new Client({ name: hostName, version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", location.href)));
  let result = CallToolResultSchema.parse(await client.callTool(publicHost
    ? { name: "trace_lineage", arguments: { paper: "Attention Is All You Need" } }
    : { name: "open_research_panel", arguments: {} }));
  const fixtureName = publicHost ? null : new URLSearchParams(location.search).get("fixture");
  document.querySelectorAll<HTMLAnchorElement>("nav a").forEach(link => {
    if (new URL(link.href).searchParams.get("fixture") === fixtureName) link.setAttribute("aria-current", "page");
  });
  const fixtures: Record<string, unknown> = {trace, cards, path, roadmap, tree:{view:"tree"}};
  const fixture = fixtureName ? fixtures[fixtureName] : undefined;
  if (fixture) result = CallToolResultSchema.parse({content:[{type:"text",text:"Development fixture — not live research data"}],structuredContent:fixture});
  const resource = await client.readResource({ uri: PANEL_URI });
  const html = resource.contents.find(item => "text" in item)?.text;
  if (typeof html !== "string") throw new Error("Missing widget resource");
  const frame = document.querySelector("iframe")!;
  const bridge = new AppBridge(client, { name: hostName, version: "0.1.0" }, { serverTools: {} }, { hostContext: { theme: "light", displayMode: "fullscreen", availableDisplayModes: ["fullscreen"] } });
  bridge.oninitialized = async () => {
    await bridge.sendToolInput({ arguments: publicHost || fixtureName === "trace" ? {paper:"Attention Is All You Need"} : {} });
    await bridge.sendToolResult(result);
    document.querySelector("#host-status")!.textContent = publicHost ? "Citation tree connected" : `MCP connected · local test host (not ChatGPT)${fixture ? " · Sample fixture: " + fixtureName + " (not live data)" : ""}`;
  };
  await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
  frame.srcdoc = publicHost ? html.replace("<html ", "<html data-public-host ") : html;
  if (publicHost) {
    const form = document.querySelector<HTMLFormElement>("#paper-form")!;
    const input = form.querySelector<HTMLInputElement>("input")!;
    const button = form.querySelector<HTMLButtonElement>("button")!;
    const status = document.querySelector("#host-status")!;
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const paper = input.value.trim();
      if (!paper || button.disabled) return;
      button.disabled = true;
      status.textContent = "Tracing references…";
      try {
        const next = CallToolResultSchema.parse(await client.callTool({ name: "trace_lineage", arguments: { paper } }));
        if (next.isError) throw new Error(next.content.find(item => item.type === "text")?.text ?? "Trace failed");
        await bridge.sendToolInput({ arguments: { paper } });
        await bridge.sendToolResult(next);
        status.textContent = "Citation tree connected";
      } catch (failure) {
        status.textContent = (failure as Error).message;
      } finally {
        button.disabled = false;
      }
    });
  }
}
void start().catch(error => { document.querySelector("#host-status")!.textContent = `Connection failed: ${error.message}`; });
