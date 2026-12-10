# ChatGPT side-panel verification

## Verified on 2026-12-10

The merged template (`main` at `4a1b7fb`, PR #10) connected to **ChatGPT Work web in Chrome** through a private custom MCP plugin. No runtime source changes were required.

- Created and connected the custom MCP plugin, then used **Try in chat**.
- `open_research_panel({})` succeeded and opened the right-side panel inside ChatGPT, with an `oaiusercontent.com` sandbox frame.
- Direct browser inspection showed **Tree of Intelligence**, **Your workspace starts here**, **Ready for your research**, and **Connected**.
- Clicking **Refresh workspace** showed the disabled/busy state, then the enabled button and **Connected**, without an error.
- An MCP SDK client also verified remote tool discovery, `open_research_panel`, and the resource MIME `text/html;profile=mcp-app`. Production `/` returned 404, so this was not the local preview host.

The UI result was observed directly in the browser; the agent in the test conversation could not independently inspect its client UI. Account-specific plugin and conversation links are retained in the task chat, not this repository.

## Reconnect or reproduce

The verification used the built server and official Homebrew `cloudflared` 2026.9.3. Run from the repository root, keeping both processes alive:

```sh
npm run build
NODE_ENV=production PORT=3004 node plugin/tree-of-intelligence/dist/server.cjs --http
```

In another terminal:

```sh
cloudflared tunnel --url http://127.0.0.1:3004 --http-host-header 127.0.0.1 --protocol http2 --no-autoupdate
```

Use the generated `https://<hostname>.trycloudflare.com/mcp` endpoint in ChatGPT's **Plugins → + → Add custom MCP server**. The host-header option satisfies the server's loopback Host validation while keeping the listener on `127.0.0.1`. The current empty, read-only demo has no authentication or provider keys.

Connect the plugin, select **Try in chat**, and ask: **Open the Tree of Intelligence research workspace.** Confirm the visible panel, then click **Refresh workspace**.

A quick tunnel stops working when its process stops; restarting creates a different hostname. Update the existing ChatGPT connection URL and refresh its metadata instead of creating duplicate plugins. Rebuild and restart the server after code changes, refresh the connection, and test in a new conversation. Never commit a temporary tunnel URL into the manifests.

## Scope and remaining work

The local stdio package remains **v0.1.1**. The private cloud registration is a separate server connection; it does not upload the local tutor skill package. Nothing was published to the public plugin directory, and the temporary tunnel is not permanent hosting.

This verifies the empty panel and its Refresh round trip. A separate manual thread-entrypoint-menu launch, native desktop rendering, the five research views with live data, research backend tools, persistence, authentication and the tutor workflow were not verified. The teammate can implement research tools within the existing shell and [MCP contract](mcp-contract.md).

References: [Connect and test in ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt), [Cloudflare quick tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).
