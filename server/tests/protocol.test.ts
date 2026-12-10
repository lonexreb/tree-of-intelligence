import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { PANEL_URI, isWorkspacePayload } from "../../shared/types.ts";
const executable = resolve("../plugin/tree-of-intelligence/dist/server.cjs");
async function verify(client: Client) {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["build_roadmap", "get_micro_lesson", "get_profile", "get_study_path", "get_workspace", "log_interaction", "open_research_panel", "save_to_path", "search_papers", "show_lesson", "trace_lineage", "whats_new"]);
  const entry = tools.find(tool => tool.name === "open_research_panel")!;
  assert.deepEqual(entry._meta?.["openai/ui"], { entrypoints: [{ type: "thread" }] });
  assert.equal((entry._meta?.ui as {resourceUri:string}).resourceUri, PANEL_URI);
  assert.equal(entry.inputSchema.additionalProperties, false);
  const initial = CallToolResultSchema.parse(await client.callTool({name:entry.name, arguments:{}}));
  assert.ok(isWorkspacePayload(initial.structuredContent));
  assert.deepEqual(initial.structuredContent.data, {});
  assert.deepEqual((await client.callTool({name:"get_workspace",arguments:{}})).structuredContent, initial.structuredContent);
  assert.equal((await client.callTool({name:entry.name,arguments:{paperId:"unexpected"}})).isError, true);
  const resource = (await client.readResource({uri:PANEL_URI})).contents[0];
  assert.equal(resource.mimeType, "text/html;profile=mcp-app");
  assert.deepEqual(resource._meta?.["openai/ui"], {availableDisplayModes:["fullscreen"],preferredDisplayMode:"fullscreen"});
  assert.ok("text" in resource && resource.text.includes('<div id="root">'));
  await assert.rejects(client.readResource({uri:"ui://unknown"}));
}
test("installed stdio bundle advertises and serves the empty panel", async () => {
  const client = new Client({name:"test",version:"1"});
  try { await client.connect(new StdioClientTransport({command:process.execPath,args:[executable,"--stdio"]})); await verify(client); }
  finally { await client.close(); }
});
test("HTTP transport supports the same MCP contract", async () => {
  const server = spawn(process.execPath,[executable,"--http"],{env:{...process.env,PORT:"0"},stdio:["ignore","ignore","pipe"]});
  try {
    // Port 0 gets an ephemeral listener; server logs its actual bound address.
    const url = await new Promise<string>((resolve,reject) => {
      const timer=setTimeout(()=>reject(new Error("Server startup timeout")),10000);
      server.once("error",e=>{clearTimeout(timer);reject(e);});
      server.once("exit",code=>{clearTimeout(timer);reject(new Error(`Server exited: ${code}`));});
      server.stderr.on("data",chunk=>{const match=String(chunk).match(/MCP endpoint: (http:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1]);}});
    });
    const client=new Client({name:"test",version:"1"});
    try { await client.connect(new StreamableHTTPClientTransport(new URL(url))); await verify(client); }
    finally { await client.close(); }
    assert.equal((await fetch(url)).status,405);
  } finally { server.kill(); }
});
