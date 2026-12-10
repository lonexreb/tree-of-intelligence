/// <reference types="@cloudflare/workers-types" />
// Cloudflare Worker entry: the same createServer() as local Node, over web-standard HTTP with KV storage.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "./app.ts";

export interface Env { OAUTH_KV: KVNamespace; OPENALEX_API_KEY?: string; OPENAI_API_KEY?: string; OPENAI_MODEL?: string }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/mcp") return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    // Stateless: one server + transport per request, like the Node entry.
    const server = createServer({ store: env.OAUTH_KV, openalexKey: env.OPENALEX_API_KEY, openaiKey: env.OPENAI_API_KEY, openaiModel: env.OPENAI_MODEL });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(request);
  },
} satisfies ExportedHandler<Env>;
