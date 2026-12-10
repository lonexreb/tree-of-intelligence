// Development MCP host: real HTTP transport + official postMessage app bridge.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
import { PANEL_URI } from "../../shared/types.ts";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
async function start() {
  const client = new Client({ name: "Local development host", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", location.href)));
  const result = CallToolResultSchema.parse(await client.callTool({ name: "open_research_panel", arguments: {} }));
  const resource = await client.readResource({ uri: PANEL_URI });
  const html = resource.contents.find(item => "text" in item)?.text;
  if (typeof html !== "string") throw new Error("Missing widget resource");
  const frame = document.querySelector("iframe")!;
  const bridge = new AppBridge(client, { name: "Local development host", version: "0.1.0" }, { serverTools: {} }, { hostContext: { theme: "light", displayMode: "fullscreen", availableDisplayModes: ["fullscreen"] } });
  bridge.oninitialized = async () => {
    await bridge.sendToolInput({ arguments: {} });
    await bridge.sendToolResult(result);
    document.querySelector("#host-status")!.textContent = "MCP connected · local test host (not ChatGPT)";
  };
  await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
  frame.srcdoc = html;
}
void start().catch(error => { document.querySelector("#host-status")!.textContent = `Connection failed: ${error.message}`; });
