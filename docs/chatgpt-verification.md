# ChatGPT side-panel and skill verification

## Empty-panel check — 2026-12-10

The merged template (`main` at `4a1b7fb`, PR #10) connected to **ChatGPT Work web in Chrome** through a private custom MCP plugin. No runtime source changes were required.

- Created and connected the custom MCP plugin, then used **Try in chat**.
- `open_research_panel({})` succeeded and opened the right-side panel inside ChatGPT, with an `oaiusercontent.com` sandbox frame.
- Direct browser inspection showed **Tree of Intelligence**, **Your workspace starts here**, **Ready for your research**, and **Connected**.
- Clicking **Refresh workspace** showed the disabled/busy state, then the enabled button and **Connected**, without an error.
- An MCP SDK client also verified remote tool discovery, `open_research_panel`, and the resource MIME `text/html;profile=mcp-app`. Production `/` returned 404, so this was not the local preview host.

The UI result was observed directly in the browser; the agent in the test conversation could not independently inspect its client UI. Account-specific plugin and conversation links are retained in the task chat, not this repository.

## Natural-language view checks — 2026-12-10

The updated MCP server was tested in **ChatGPT Work web in Chrome**, using **GPT-6.2 Sol / Light** and the existing private plugin connection. Each request below produced an `open_demo_view` call and the corresponding view in the actual `oaiusercontent.com` side-panel frame:

| Request entered in ChatGPT | Selected `view` | Observed result |
| --- | --- | --- |
| “请在侧边面板展示知识树的 ASCII 动画 demo。” | `trace` | ASCII knowledge-tree animation |
| “Switch the side panel to learning cards.” | `cards` | Learning cards |
| “Show me the learning roadmap demo.” | `roadmap` | Learning roadmap |
| “打开学习进度和 skill map 的示例视图。” | `path` | Sample study progress and skill map |
| “Open the paper browser demo, with the search interface.” | `tree` | Paper browser/search interface |

For every view, direct browser inspection confirmed the matching selected view button, expected content, **Connected**, and the **Demo · sample data, not live research** banner. The Cards **Next card** button advanced the content. The shell's view button also switched from Paper browser back to ASCII tree without another chat request. These were real ChatGPT-hosted panels, not the local preview page. The fixtures remained fixed samples throughout.

## Explicit skill check — 2026-12-10

The existing private cloud plugin was updated in place through **Edit → Add skill**, adding the source `SKILL.md` and `agents/openai.yaml` for **Open Research View**, then **Save and publish**. Its resulting private release was **v1.1.0**, showing **Skills 1** and **Apps 1**. Read-back matched the uploaded skill source, and the existing app connection was retained. No duplicate plugin was created, no audience was changed, and nothing was submitted to the public directory.

In a fresh conversation, the request **“Use the open-research-view skill to show cards.”** invoked the tool and displayed the actual Cards panel. Expanded work showed the skill-use announcement, “I’ll use the open-research-view skill…”. This verifies explicit skill invocation as well as natural-language tool selection.

The local source package is separately versioned as **v0.1.2** and includes all three skills: `open-research-view`, `bruno-micro-lesson`, and `socratic-tutor`. Only the view-opening skill was installed into this cloud plugin. This check does not establish that the full Bruno/Socratic tutoring workflow is available in ChatGPT.

Plugin Creator's source connector returned 404 for this custom MCP registration, so the existing plugin's supported browser editor was used for the skill update. The server, plugin identity, connection, and audience were preserved.

## Automated checks

The final `npm test` run passed the build, web/server typechecks, skill-map checks, **2 MCP protocol tests**, and **21 browser tests**. The browser suite includes all five tool-backed demo views, selection-preserving Refresh and recovery, four overlapping-request cases, disabled backend controls in demo mode, and working card navigation/answer reveal. These checks supplement the native ChatGPT observations above; they do not test live research providers or persistence.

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

Use the generated `https://<hostname>.trycloudflare.com/mcp` endpoint in the existing ChatGPT plugin's connection settings. For a first connection only, use **Plugins → + → Add custom MCP server**. The host-header option satisfies the server's loopback Host validation while keeping the listener on `127.0.0.1`. The current empty workspace and fixture demos are read-only and have no authentication or provider keys.

Connect the plugin, select **Try in chat**, and ask: **Open the Tree of Intelligence research workspace.** Confirm the visible panel, then click **Refresh workspace**. To exercise the view tool, use any request in the natural-language table above. Confirm both the actual panel and its Demo banner.

For skills, server registration and tool-metadata refresh do not upload files from `plugin/skills/`. Open the existing cloud plugin's editor, add or update **Open Research View** with its `SKILL.md` and `agents/openai.yaml`, save the private release, verify the existing app is still attached, then test the explicit skill request in a new chat. Other teammates must install the appropriate package or skill in their own host; local package availability does not imply cloud installation.

A quick tunnel stops working when its process stops; restarting creates a different hostname. Update the existing ChatGPT connection URL and refresh its metadata instead of creating duplicate plugins. Rebuild and restart the server after code changes, refresh the connection, and test in a new conversation. Never commit a temporary tunnel URL into the manifests.

## UI cache and resource versions

During verification, the live endpoint's HTML SHA matched the latest build, but ChatGPT still rendered an older UI under the original resource URI, even in a new chat after **Refresh tools**. The [official UI guidance](https://developers.openai.com/plugins/build/chatgpt-ui) identifies the resource URI as the cache key and recommends a new URI when changing the UI.

The server now keeps the canonical `ui://tree-of-intelligence/research-panel` and the `open_research_panel` metadata unchanged. `open_demo_view` points to a separately registered alias:

```text
ui://tree-of-intelligence/research-panel/demo-<first 12 hex characters of SHA256(WIDGET_HTML)>
```

Both aliases serve the same self-contained HTML, CSP and display metadata. There is still one frontend and one bridge per panel. A UI rebuild changes the demo alias only when the generated HTML changes; restarting an unchanged bundle does not create a new cache key.

After editing frontend code:

1. Run `npm run build`, then restart the MCP server with the rebuilt bundle.
2. Use **Refresh tools** on the existing ChatGPT plugin connection so `open_demo_view` advertises its new alias.
3. Start a new chat and request a demo view. Inspect the actual panel for the changed UI; a successful tool response alone is insufficient.
4. If it is still stale, compare the live tool's `_meta.ui.resourceUri` and the resource HTML with the current build before changing the endpoint or recreating the plugin.

The final alias revision **passed native ChatGPT acceptance** in a fresh Work chat. The explicit request **“Use open-research-view to show the cards demo.”** displayed the latest Cards panel with **Save to path disabled**. **Next card** advanced **Why drop recurrence?** to **Soft lookup**. **Refresh** entered its busy state, returned to enabled, and preserved **Cards** and **Connected**. This final recheck confirms that ChatGPT loaded the revised demo UI rather than the previously cached canonical resource.

## Scope and remaining work

The local stdio package is **v0.1.2**; the existing private cloud plugin with the added view-opening skill is **v1.1.0**. They have separate release histories. Nothing was published to the public plugin directory, and the temporary tunnel is not permanent hosting. Both the server and tunnel processes must remain running for this connection to work.

Verified scope is the empty panel/Refresh, all five sample views through natural language, view-button switching, card navigation, and an explicit view-opening skill invocation in ChatGPT Work web. The latest resource-alias recheck also confirmed disabled Cards saving and Refresh preserving the selected Cards view. Live search, arbitrary-paper lineage or lessons, saves, personal learning progress, authentication, native desktop rendering, separate manual thread-entrypoint-menu launch, and the complete tutoring workflow remain pending or unverified. The paper-browser demo exposes the search interface but does not run a live search; backend-dependent demo controls are disabled. The teammate can implement real research tools within the existing shell and [MCP contract](mcp-contract.md).

References: [Connect and test in ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt), [Cloudflare quick tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).
