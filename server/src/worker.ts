/// <reference types="@cloudflare/workers-types" />
// Cloudflare Worker entry: the same createServer() as local Node, plus OAuth 2.1 with GitHub sign-in.
// /mcp works signed out (search, trace, cards); a valid token adds the learner (paths, profile).
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { OAuthAuthorizationServer, AuthorizationError, authorizationErrorRedirect, type ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { createServer } from "./app.ts";

export interface Env {
  OAUTH_KV: KVNamespace;
  PUBLIC_ORIGIN?: string;                 // e.g. https://tree-of-intelligence.<acct>.workers.dev (defaults to the request origin)
  OPENALEX_API_KEY?: string; OPENAI_API_KEY?: string; OPENAI_MODEL?: string;
  HEYGEN_API_KEY?: string; // Status/URL refresh only; KV cannot lock paid submissions.
  GITHUB_CLIENT_ID?: string; GITHUB_CLIENT_SECRET?: string;
}
interface Props { uid: string }
const SCOPES = ["paths"];

const servers = new Map<string, OAuthAuthorizationServer<Env>>();
function authServer(origin: string) {
  let s = servers.get(origin);
  if (!s) servers.set(origin, s = new OAuthAuthorizationServer<Env>({
    issuer: origin, resources: [`${origin}/mcp`], defaultResource: `${origin}/mcp`,
    authorizeEndpoint: "/authorize", tokenEndpoint: "/token", clientRegistrationEndpoint: "/register",
    clientIdMetadataDocumentEnabled: true, scopesSupported: SCOPES,
  }));
  return s;
}

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (body: string, headers = new Headers()) => {
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Banyan Tree</title>
<style>body{font:15px/1.5 ui-monospace,Menlo,monospace;background:#111214;color:#e8e6e3;max-width:460px;margin:12vh auto;padding:0 20px}b{color:#ffd180}button{font:inherit;padding:6px 14px;margin-right:8px;background:#1b1d20;color:#fff0c2;border:1px solid #3a3d42;border-radius:4px;cursor:pointer}</style>${body}`, { headers });
};
const consentPage = (d: ConsentDescription, handle: string) => `
<h1>Sign in to Banyan Tree</h1>
<p><b>${esc(d.clientName)}</b> wants to save your study path and learning progress.</p>
<p>${d.clientDomain ? `Published by <b>${esc(d.clientDomain)}</b>.` : "This app registered itself; its name is not verified."} Access goes to <b>${esc(d.redirectHost)}</b>.</p>
${d.redirectIsLoopback ? "<p><b>This sends access to an app on your computer.</b> Continue only if you just started signing in from it.</p>" : ""}
<p>You will sign in with GitHub. Banyan keeps only an anonymous id, never your email or GitHub token.</p>
<form method="post"><input type="hidden" name="handle" value="${esc(handle)}">
<button name="decision" value="approve">Continue with GitHub</button><button name="decision" value="deny">Cancel</button></form>`;

const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = (s: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));

async function authorize(req: Request, env: Env, origin: string): Promise<Response> {
  const oauth = authServer(origin).getOAuthApi(env);
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return page("<p>Sign-in is not configured on this server yet.</p>");
  try {
    if (req.method === "GET") {
      const request = await oauth.parseAuthRequest(req);
      const details = await oauth.describeConsent(request);
      const consent = await oauth.beginConsent(request);
      return page(consentPage(details, consent.handle), consent.headers);
    }
    const form = await req.formData();
    const handle = String(form.get("handle"));
    if (form.get("decision") !== "approve") return new Response(null, { status: 302, headers: (await oauth.denyConsent(req, handle)).headers });
    const approved = await oauth.approveConsent(req, handle, { scope: SCOPES });
    const verifier = crypto.randomUUID() + crypto.randomUUID();
    const { state, headers } = await oauth.beginUpstream(approved.request, { data: { verifier }, headers: approved.headers });
    const gh = new URL("https://github.com/login/oauth/authorize");
    gh.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: `${origin}/callback`, state, code_challenge: b64url(await sha256(verifier)), code_challenge_method: "S256", allow_signup: "true" }).toString();
    headers.set("Location", gh.toString());
    return new Response(null, { status: 302, headers });
  } catch (e) {
    if (e instanceof AuthorizationError && e.redirectUri) return Response.redirect(e.redirectTo!, 302);
    return page(`<p>Sign-in could not start: ${esc(e instanceof Error ? e.message : "unknown error")}</p>`);
  }
}

async function callback(req: Request, env: Env, origin: string): Promise<Response> {
  const oauth = authServer(origin).getOAuthApi(env);
  try {
    const { request, data, headers } = await oauth.finishUpstream<{ verifier: string }>(req);
    const q = new URL(req.url).searchParams;
    const deny = () => { headers.set("Location", authorizationErrorRedirect(request, "access_denied")); return new Response(null, { status: 302, headers }); };
    if (q.get("error") || !q.get("code")) return deny();
    const tok: any = await (await fetch("https://github.com/login/oauth/access_token", {
      method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: q.get("code"), redirect_uri: `${origin}/callback`, code_verifier: data.verifier }),
    })).json();
    if (!tok.access_token) return deny();
    const user: any = await (await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${tok.access_token}`, "User-Agent": "banyan-tree", Accept: "application/vnd.github+json" } })).json();
    if (!user.id) return deny();
    // Opaque, stable learner id; the GitHub token is dropped here and never stored.
    const uid = b64url(await sha256(`github:${user.id}`)).slice(0, 22);
    const { redirectTo } = await oauth.completeAuthorization({ request, userId: uid, metadata: {}, scope: SCOPES, props: { uid } satisfies Props });
    headers.set("Location", redirectTo);
    return new Response(null, { status: 302, headers });
  } catch (e) {
    return page(`<p>Sign-in failed: ${esc(e instanceof Error ? e.message : "unknown error")}. Close this tab and try again.</p>`);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const origin = (env.PUBLIC_ORIGIN ?? url.origin).replace(/\/$/, "");
    const resource = `${origin}/mcp`, metadataUrl = `${origin}/.well-known/oauth-protected-resource/mcp`;

    if (url.pathname === "/.well-known/oauth-protected-resource" || url.pathname === "/.well-known/oauth-protected-resource/mcp") {
      return Response.json({ resource, authorization_servers: [origin], scopes_supported: SCOPES, bearer_methods_supported: ["header"], resource_name: "Banyan Tree" });
    }
    if (url.pathname === "/authorize") return authorize(request, env, origin);
    if (url.pathname === "/callback") return callback(request, env, origin);
    if (url.pathname !== "/mcp") return authServer(origin).fetch(request, env, ctx); // token, register, AS metadata, revoke
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });

    // A token is optional; when present it must be valid (so ChatGPT refreshes or re-links instead of silently going anonymous).
    let userId: string | undefined;
    const bearer = request.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (bearer) {
      const v = await authServer(origin).validateToken<Props>(resource, bearer, env);
      if (!v) return new Response("invalid_token", { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${metadataUrl}", error="invalid_token"` } });
      userId = v.props.uid;
    }
    const server = createServer({ store: env.OAUTH_KV, openalexKey: env.OPENALEX_API_KEY, openaiKey: env.OPENAI_API_KEY, openaiModel: env.OPENAI_MODEL, heygenKey: env.HEYGEN_API_KEY, userId, resourceMetadataUrl: metadataUrl });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(request);
  },
} satisfies ExportedHandler<Env>;
