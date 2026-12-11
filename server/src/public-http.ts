import type { IncomingMessage, ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./app.ts";
import { memoryStore } from "./papers.ts";

const store = memoryStore();

export default async function handleMcp(request: IncomingMessage & { body?: unknown }, response: ServerResponse) {
  if (request.method !== "POST") {
    response.writeHead(405, { Allow: "POST" }).end();
    return;
  }
  const server = createServer({ store, publicTree: true });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  response.once("close", () => { void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(request, response, request.body);
}
