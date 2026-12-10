import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { createServer, type Deps } from "./app.ts";
import { defaultStorePath, fileStore } from "./node_store.ts";

// Local plugin: one learner on this machine, progress kept in ~/.banyan-tree/store.json. Keys come from the environment.
const store = fileStore();
// Stdio processes can be independent. Keep disposable provider caches away from learner writes.
const cache = fileStore(`${defaultStorePath()}.research-cache`);
const deps = (stdio: boolean): Deps => ({
  store, cache, openalexKey: process.env.OPENALEX_API_KEY,
  publicTree: !stdio && process.argv.includes("--public-tree"),
  userId: process.env.BANYAN_LOCAL_USER ?? (stdio ? "local" : undefined), // HTTP (tunnel) stays signed out unless set
});

async function main() {
  if (!process.argv.includes("--http")) {
    await createServer(deps(true)).connect(new StdioServerTransport());
    return;
  }
  const host = process.env.HOST ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? 3001);
  const app = createMcpExpressApp({ host });
  app.post("/mcp", async (req, res) => {
    const server = createServer(deps(false));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { void transport.close(); void server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "MCP request failed" } });
    }
  });
  app.all("/mcp", (_req, res) => { res.status(405).set("Allow", "POST").end(); });
  // Development host only; never included in the MCP resource or enabled in production by default.
  if (process.env.NODE_ENV !== "production") {
    app.get("/", async (_req, res) => {
      try { res.type("html").send(await readFile(join(__dirname, "preview.html"), "utf8")); }
      catch { res.status(404).send("Run npm run build first."); }
    });
  }
  const listener = app.listen(port, host, () => {
    const address = listener.address();
    const actualPort = typeof address === "object" && address ? address.port : port;
    console.error(`MCP endpoint: http://${host}:${actualPort}/mcp\nLocal test host: http://${host}:${actualPort}/`);
  });
  const shutdown = () => { listener.close(); listener.closeAllConnections(); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
