// Manual live check (hits OpenAlex): node server/tests/smoke.live.ts "<paper>"
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const c = new Client({ name: "smoke", version: "1" });
await c.connect(new StdioClientTransport({ command: process.execPath, args: [new URL("../../plugin/tree-of-intelligence/dist/server.cjs", import.meta.url).pathname] }));
const t0 = Date.now();
const r: any = await c.callTool({ name: "trace_lineage", arguments: { paper: process.argv[2] ?? "Attention Is All You Need" } });
console.log(r.content[0].text, `(${Date.now() - t0} ms)`);
const l = r.structuredContent?.lineage;
if (l) { const by = new Map(l.nodes.map((p: any) => [p.id, p])); console.log("main line:", l.mainLine.map((id: string) => `${(by.get(id) as any).title.slice(0, 40)} ${(by.get(id) as any).year}`).join(" ← ")); }
await c.close();
