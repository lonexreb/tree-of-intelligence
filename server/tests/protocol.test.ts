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
import { PANEL_URI, isWorkspacePayload } from "../../shared/types.ts";
import { parsePanelPayload } from "../../web/src/payload.ts";
const executable = resolve("../plugin/tree-of-intelligence/dist/server.cjs");
const demoViews = ["trace", "cards", "roadmap", "path", "tree"] as const;
const demoLabel = "Demo · sample data, not live research";
async function verify(client: Client) {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["build_roadmap", "get_lesson_video", "get_micro_lesson", "get_profile", "get_study_path", "get_workspace", "log_interaction", "open_demo_view", "open_research_panel", "save_to_path", "search_papers", "show_lesson", "start_lesson_video", "trace_lineage", "whats_new"]);
  const entry = tools.find(tool => tool.name === "open_research_panel")!;
  assert.deepEqual(entry._meta?.["openai/ui"], { entrypoints: [{ type: "thread" }] });
  assert.equal((entry._meta?.ui as {resourceUri:string}).resourceUri, PANEL_URI);
  assert.equal(entry.inputSchema.additionalProperties, false);
  const initial = CallToolResultSchema.parse(await client.callTool({name:entry.name, arguments:{}}));
  assert.ok(isWorkspacePayload(initial.structuredContent));
  assert.deepEqual(initial.structuredContent.data, {});
  assert.deepEqual((await client.callTool({name:"get_workspace",arguments:{}})).structuredContent, initial.structuredContent);
  assert.equal((await client.callTool({name:entry.name,arguments:{paperId:"unexpected"}})).isError, true);
  const adam = CallToolResultSchema.parse(await client.callTool({name:"get_micro_lesson",arguments:{paperId:"W2964121744"}}));
  const lessonPayload = parsePanelPayload(adam.structuredContent);
  assert.equal(lessonPayload.view, "cards");
  const lessonTool = tools.find(tool => tool.name === "get_micro_lesson")!;
  const lessonUri = (lessonTool._meta?.ui as {resourceUri:string}).resourceUri;
  assert.match(lessonUri, /\/lesson-[a-f0-9]{12}$/);
  assert.equal(lessonTool.annotations?.readOnlyHint,true);
  if (lessonPayload.view === "cards") {
    assert.equal(lessonPayload.lesson.reading?.sourceVersion, "arXiv:1412.6980v9");
    assert.equal(lessonPayload.lesson.cards.length, 6);
    assert.equal(lessonPayload.lesson.video?.status, "unavailable");
    // Host-authored introductions must keep Adam's curated reading and video package.
    const shown = CallToolResultSchema.parse(await client.callTool({name:"show_lesson",arguments:{paperId:"W2964121744",cards:lessonPayload.lesson.cards}}));
    const shownPayload = parsePanelPayload(shown.structuredContent);
    assert.equal(shownPayload.view,"cards");
    if (shownPayload.view === "cards") {
      assert.equal(shownPayload.lesson.model,"host");
      assert.deepEqual(shownPayload.lesson.reading,lessonPayload.lesson.reading);
      assert.deepEqual(shownPayload.lesson.video,lessonPayload.lesson.video);
    }
  }
  const showTool = tools.find(tool => tool.name === "show_lesson")!;
  assert.equal((showTool._meta?.ui as {resourceUri:string}).resourceUri,lessonUri);
  assert.equal((await client.callTool({name:"show_lesson",arguments:{paperId:"W2964121744",cards:[]}})).isError,true);
  const video = await client.callTool({name:"get_lesson_video",arguments:{paperId:"W2964121744"}});
  assert.equal((video.structuredContent as any)?.video.status, "unavailable");
  assert.equal((await client.callTool({name:"start_lesson_video",arguments:{paperId:"W1"}})).isError, true);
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
    // Opening a demo must not replace another caller's empty workspace state.
    for (const name of ["get_workspace", "open_research_panel"]) {
      assert.deepEqual((await client.callTool({name,arguments:{}})).structuredContent, initial.structuredContent);
    }
  }
  for (const args of [{}, {view:"unknown"}, {view:null}, {view:"cards",paperId:"unrelated-paper"}]) {
    assert.equal((await client.callTool({name:demo.name,arguments:args})).isError, true, `reject unsupported demo arguments ${JSON.stringify(args)}`);
  }
  const resource = (await client.readResource({uri:PANEL_URI})).contents[0];
  const traceUri = (tools.find(tool => tool.name === "trace_lineage")!._meta?.ui as {resourceUri:string}).resourceUri;
  assert.match(traceUri, /\/trace-[a-f0-9]{12}$/);
  const traceResource = (await client.readResource({uri:traceUri})).contents[0];
  assert.ok("text" in traceResource && "text" in resource && traceResource.text === resource.text);
  assert.deepEqual(traceResource._meta, resource._meta);
  const pilotTrace = await client.callTool({name:"trace_lineage",arguments:{paper:"W2626778328"}});
  const pilotPayload = parsePanelPayload(pilotTrace.structuredContent);
  assert.equal(pilotPayload.view,"trace");
  if (pilotPayload.view === "trace") {
    assert.equal(pilotPayload.lineage.rankingBasis,"in-paper-occurrences");
    assert.deepEqual(pilotPayload.lineage.mainLine,["W2626778328","W2525778437"]);
    assert.equal(pilotPayload.lineage.stoppedBecause,"out-of-corpus");
    assert.deepEqual(pilotPayload.lineage.edges.map(edge=>edge.occurrences),[8,8,5]);
  }
  const lessonResource = (await client.readResource({uri:lessonUri})).contents[0];
  assert.deepEqual(lessonResource._meta,resource._meta);
  assert.ok("text" in lessonResource && "text" in resource && lessonResource.text === resource.text);
  assert.equal(resource.mimeType, "text/html;profile=mcp-app");
  assert.deepEqual(resource._meta?.["openai/ui"], {availableDisplayModes:["fullscreen"],preferredDisplayMode:"fullscreen"});
  assert.ok("text" in resource && resource.text.includes('<div id="root">'));
  const demoResource = (await client.readResource({uri:demoResourceUri})).contents[0];
  assert.equal(demoResource.uri, demoResourceUri);
  assert.equal(demoResource.mimeType, resource.mimeType);
  assert.deepEqual(demoResource._meta, resource._meta);
  assert.ok("text" in demoResource);
  assert.equal(demoResource.text, resource.text);
  await assert.rejects(client.readResource({uri:"ui://unknown"}));
}
test("installed stdio bundle serves the empty panel and validated demo views", async () => {
  const storeDir = await mkdtemp(join(tmpdir(), "toi-protocol-"));
  const client = new Client({name:"test",version:"1"});
  try { await client.connect(new StdioClientTransport({command:process.execPath,args:[executable,"--stdio"],env:{BANYAN_STORE:join(storeDir,"store.json")}})); await verify(client); }
  finally { await client.close(); await rm(storeDir,{recursive:true,force:true}); }
});
test("HTTP transport supports the same MCP contract", async () => {
  const storeDir = await mkdtemp(join(tmpdir(), "toi-protocol-"));
  const server = spawn(process.execPath,[executable,"--http"],{env:{...process.env,PORT:"0",BANYAN_STORE:join(storeDir,"store.json")},stdio:["ignore","ignore","pipe"]});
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
  } finally { server.kill(); await rm(storeDir,{recursive:true,force:true}); }
});
