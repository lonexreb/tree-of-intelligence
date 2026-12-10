import test from "node:test";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { PANEL_URI } from "../../shared/types.ts";
import { parsePanelPayload } from "../../web/src/payload.ts";
const executable = resolve("../plugin/tree-of-intelligence/dist/server.cjs");
const demoViews = ["trace", "cards", "roadmap", "path", "tree"] as const;
const demoLabel = "Demo · sample data, not live research";
async function verify(client: Client) {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["build_roadmap", "get_micro_lesson", "get_profile", "get_study_path", "get_workspace", "log_interaction", "open_demo_view", "open_research_panel", "save_to_path", "search_papers", "show_lesson", "trace_lineage", "whats_new"]);
  const entry = tools.find(tool => tool.name === "open_research_panel")!;
  assert.deepEqual(entry._meta?.["openai/ui"], { entrypoints: [{ type: "thread" }] });
  assert.equal((entry._meta?.ui as {resourceUri:string}).resourceUri, PANEL_URI);
  assert.equal(entry.inputSchema.additionalProperties, false);
  const initial = CallToolResultSchema.parse(await client.callTool({name:entry.name, arguments:{}}));
  const starter = parsePanelPayload(initial.structuredContent);
  assert.equal(starter.view, "trace");
  assert.ok(!starter.demo);
  assert.equal(starter.lineage.nodes[0].title, "Attention Is All You Need");
  assert.deepEqual((await client.callTool({name:"get_workspace",arguments:{}})).structuredContent, initial.structuredContent);
  assert.equal((await client.callTool({name:entry.name,arguments:{paperId:"unexpected"}})).isError, true);
  const demo = tools.find(tool => tool.name === "open_demo_view")!;
  const demoResourceUri = (demo._meta?.ui as {resourceUri:string}).resourceUri;
  const demoResourcePrefix = `${PANEL_URI}/demo-`;
  assert.ok(demoResourceUri.startsWith(demoResourcePrefix));
  assert.match(demoResourceUri.slice(demoResourcePrefix.length), /^[a-f0-9]{12}$/);
  assert.equal(demo.annotations?.readOnlyHint, true);
  assert.equal(demo.annotations?.destructiveHint, false);
  assert.equal(demo.annotations?.openWorldHint, false);
  assert.equal(demo.inputSchema.additionalProperties, false);
  for (const view of demoViews) {
    const result = CallToolResultSchema.parse(await client.callTool({name:demo.name,arguments:{view}}));
    assert.notEqual(result.isError, true, `${view} should render successfully`);
    const payload = parsePanelPayload(result.structuredContent);
    assert.equal(payload.view, view);
    assert.deepEqual(result.structuredContent?.demo, {source:"bundled-fixture",label:demoLabel});
    assert.ok(result.content.some(item => item.type === "text" && item.text.includes(demoLabel)), `${view} must label its sample data for the model`);
    // Opening a demo must not replace another caller's starter trace.
    for (const name of ["get_workspace", "open_research_panel"]) {
      assert.deepEqual((await client.callTool({name,arguments:{}})).structuredContent, initial.structuredContent);
    }
  }
  for (const args of [{}, {view:"unknown"}, {view:null}, {view:"cards",paperId:"unrelated-paper"}]) {
    assert.equal((await client.callTool({name:demo.name,arguments:args})).isError, true, `reject unsupported demo arguments ${JSON.stringify(args)}`);
  }
  const resource = (await client.readResource({uri:PANEL_URI})).contents[0];
  assert.equal(resource.mimeType, "text/html;profile=mcp-app");
  assert.deepEqual(resource._meta?.["openai/ui"], {availableDisplayModes:["fullscreen"],preferredDisplayMode:"fullscreen"});
  assert.ok("text" in resource && resource.text.includes('<div id="root">'));
  const demoResource = (await client.readResource({uri:demoResourceUri})).contents[0];
  assert.equal(demoResource.uri, demoResourceUri);
  assert.equal(demoResource.mimeType, resource.mimeType);
  assert.deepEqual(demoResource._meta, resource._meta);
  assert.ok("text" in demoResource);
  assert.equal(demoResource.text, resource.text);

  const trace = tools.find(tool => tool.name === "trace_lineage")!;
  const traceUri = (trace._meta?.ui as {resourceUri:string}).resourceUri;
  assert.equal(traceUri, demoResourceUri.replace("/demo-", "/trace-"));
  const traceResource = (await client.readResource({uri:traceUri})).contents[0];
  assert.ok("text" in traceResource && traceResource.text === resource.text);
  for (const paper of ["Deep Residual Learning for Image Recognition", "https://arxiv.org/abs/1512.03385v1"]) {
    const traced = await client.callTool({name:"trace_lineage",arguments:{paper}});
    const payload = parsePanelPayload(traced.structuredContent);
    assert.equal(payload.view, "trace");
    assert.ok(!payload.demo);
    assert.equal(payload.lineage.nodes[0].title, "Deep Residual Learning for Image Recognition");
    assert.ok(payload.lineage.nodes.length > 1);
  }
  assert.equal((await client.callTool({name:"trace_lineage", arguments:{paper:"  "}})).isError, true);
  await assert.rejects(client.readResource({uri:"ui://unknown"}));
}
test("installed stdio bundle discovers the starter tree, live trace, and labeled samples", async () => {
  const storeDir = await mkdtemp(join(tmpdir(), "toi-protocol-"));
  const client = new Client({name:"test",version:"1"});
  try { await client.connect(new StdioClientTransport({command:process.execPath,args:[executable,"--stdio"],env:{BANYAN_STORE:join(storeDir,"store.json")}})); await verify(client); }
  finally { await client.close(); await rm(storeDir,{recursive:true,force:true}); }
});
async function verifyHttp(check: (client: Client) => Promise<void>, args: string[] = []) {
  const storeDir = await mkdtemp(join(tmpdir(), "toi-protocol-"));
  const server = spawn(process.execPath,[executable,"--http",...args],{env:{...process.env,PORT:"0",BANYAN_STORE:join(storeDir,"store.json")},stdio:["ignore","ignore","pipe"]});
  try {
    // Port 0 gets an ephemeral listener; server logs its actual bound address.
    const url = await new Promise<string>((resolve,reject) => {
      const timer=setTimeout(()=>reject(new Error("Server startup timeout")),10000);
      server.once("error",e=>{clearTimeout(timer);reject(e);});
      server.once("exit",code=>{clearTimeout(timer);reject(new Error(`Server exited: ${code}`));});
      server.stderr.on("data",chunk=>{const match=String(chunk).match(/MCP endpoint: (http:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1]);}});
    });
    const client=new Client({name:"test",version:"1"});
    try { await client.connect(new StreamableHTTPClientTransport(new URL(url))); await check(client); }
    finally { await client.close(); }
    assert.equal((await fetch(url)).status,405);
  } finally { server.kill(); await rm(storeDir,{recursive:true,force:true}); }
}
test("HTTP transport supports the same MCP contract", () => verifyHttp(verify));

test("the public tree publishes only anonymous lookup tools and serves its live-trace widget", () => {
  return verifyHttp(async client => {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name).sort(), ["get_workspace", "open_research_panel", "search_papers", "trace_lineage"]);
    for (const tool of tools) assert.deepEqual(tool._meta?.securitySchemes, [{ type: "noauth" }]);
    const trace = tools.find(tool => tool.name === "trace_lineage")!;
    const uri = (trace._meta?.ui as {resourceUri:string}).resourceUri;
    assert.equal((await client.readResource({uri})).contents[0].mimeType, "text/html;profile=mcp-app");
    const result = await client.callTool({name:"trace_lineage", arguments:{paper:"1512.03385"}});
    const payload = parsePanelPayload(result.structuredContent);
    assert.equal(payload.view, "trace");
    assert.equal(payload.lineage.nodes[0].title, "Deep Residual Learning for Image Recognition");
    assert.equal(payload.levels, undefined);
  }, ["--public-tree"]);
});
