# ChatGPT side-panel and skill verification

## Personal cloud tree — 2026-12-10

The new Personal plugin connects to the Node v0.3.0 tree server using
`--http --public-tree`. The four advertised tools allow anonymous research
lookup and panel refresh. ChatGPT assigned the installed cloud plugin version
1.0.0 and requires subsequent releases to increase that number.

In a fresh foreground Codex chat the hosted cloud tool returned a live 22-paper
Attention trace and opened its native panel. Entering arXiv `1512.03385`
switched to the 24-paper ResNet tree. Entering `1810.04805` switched to BERT.
Two native panel captures 6.6 seconds apart showed the citation highlight
advance during the animation. The panel remained open on BERT.

The Personal connection uses a temporary HTTPS tunnel with an isolated local
cache. Keep the Node server and tunnel running for the connection to work.

## Local live-tree package v0.3.0

The local package was installed from `tree-of-intelligence-dev`. MCP Inspector
listed the entrypoint and trace tools, read the compiled MCP App resource,
returned a 24-paper ResNet graph, and rejected blank input. A fresh Codex CLI
session invoked the installed MCP plugin and returned a 10-paper trace for
*Denoising Diffusion Probabilistic Models* at depth two. The iframe test exercised
a failed lookup, retry, the new tree's animation, and Refresh.
In a separate stdio check with an isolated cache, that same graph took 448 ms on
first lookup and 2 ms from the cache after restarting the server.

The earlier private cloud plugin used the five explicit demo views. The local
install and Personal cloud release have separate version histories.

To debug a connected release, check tool discovery and its `_meta.ui.resourceUri`
with MCP Inspector first. Call `trace_lineage` for arXiv `2006.11239` and check
the structured seed and returned citation graph. Check that the resource returns
`text/html;profile=mcp-app`. Then refresh the connection's tools, start a fresh
conversation, and trace the same paper in the host.
[Hackathon builder guide](https://built-for-chatgpt-dec-2026.openai.chatgpt.site/#connect-and-test-your-plugin) · [OpenAI troubleshooting](https://developers.openai.com/plugins/deploy/troubleshooting)

The checks below cover the earlier `codex/mcp-demo-views` release through
`10777e6` with the same UI hash as the visual check at `57feb78`.

## Final remote protocol recheck — 2026-12-10

After the `10777e6` merge, the existing tunnel's Node process was restarted with a fresh dedicated temporary `BANYAN_STORE` and with provider keys and `BANYAN_LOCAL_USER` unset. An MCP SDK client verified **12 registered tools**, successful `open_demo_view` calls for all five views with their matching `view` and `bundled-fixture` marker, and an error from `get_profile` confirming signed-out access. The resource alias was `demo-4bcf1c85ff7f`, matching the built HTML and the UI already inspected in ChatGPT. No personal store was reused, and no live provider or OAuth flow was exercised.

## Latest merged UI check — 2026-12-10

After rebuilding the merged source, restarting the existing remote Node process, selecting **Refresh tools**, and starting a fresh ChatGPT Work chat:

- **“Use open-research-view to show the cards demo.”** opened the updated six-card UI, with **Card 1 of 6** and diagrams. On Card 6, **Your answer**, **Send answer**, **Save to path**, and **Quiz me** were disabled; **Show answer** still worked. Refresh preserved **Cards** and **Connected**.
- **“切换到知识树的 ASCII 动画 demo。”** opened the actual ASCII trace with sample learner levels, focus and due markers. The Demo banner and **Connected** were visible.

These observations confirm the final merged UI hash loaded in the real ChatGPT side panel. The Node process was explicitly launched without `OPENAI_API_KEY`, `OPENALEX_API_KEY`, or `BANYAN_LOCAL_USER`, so the checked session was signed out and had no provider keys. No live backend, GitHub OAuth or provider workflow was validated by these demo requests.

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

The local source package is separately versioned as **v0.2.0** and includes all three skills: `open-research-view`, `bruno-micro-lesson`, and `socratic-tutor`. Only the view-opening skill was installed into this cloud plugin. This check does not establish that the full Bruno/Socratic tutoring workflow is available in ChatGPT.

Plugin Creator's source connector returned 404 for this custom MCP registration, so the existing plugin's supported browser editor was used for the skill update. The server, plugin identity, connection, and audience were preserved.

## Automated checks

The final `10777e6` integration's `npm test` run passed build, web/server typechecks, skill-map checks, **12 server tests** and **24 browser tests**. The stdio and HTTP protocol tests use isolated temporary `BANYAN_STORE` files. Browser coverage includes all five demos, Refresh/recovery, overlapping requests, telemetry during rendering, both local-response completion orders, disabled backend controls and working answer reveal. These checks supplement the earlier native ChatGPT observations; they do not validate live providers or deployed persistence.

## Worker packaging check

`wrangler deploy --dry-run` passed again for the final `10777e6` integration. This checked the deployment bundle without deploying a Worker. Actual KV provisioning, secrets, GitHub OAuth configuration and deployed-host acceptance remain separate tasks.

## Reconnect or reproduce

The verification used the built server and official Homebrew `cloudflared` 2026.9.3. Run from the repository root, keeping both processes alive:

```sh
npm run build
DEMO_STORE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/tree-of-intelligence-demo.XXXXXX")"
env -u OPENAI_API_KEY -u OPENALEX_API_KEY -u BANYAN_LOCAL_USER BANYAN_STORE="$DEMO_STORE_DIR/store.json" NODE_ENV=production PORT=3004 node plugin/tree-of-intelligence/dist/server.cjs --http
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

The initial alias revision passed native ChatGPT acceptance with working Cards navigation and Refresh preserving Cards/Connected. After merging the updated backend and UI, the new HTML-hash alias also passed the [latest merged UI check](#latest-merged-ui-check--2026-12-10): the six-card layout, disabled demo controls, answer reveal and updated ASCII trace were observed directly. This confirms ChatGPT loaded the merged demo UI rather than the previously cached canonical resource.

## Backend source and remaining deployment work

Main through `10777e6` implements nine research/profile handlers: `search_papers`, `trace_lineage`, `get_micro_lesson`, `save_to_path`, `get_study_path`, `log_interaction`, `get_profile`, `whats_new` and `build_roadmap`. The `Papers` adapter uses 4,876 distinct snapshot works and OpenAlex; roadmaps select snapshot branches, while arXiv updates need no key and are cached for one hour. The Worker implements OAuth 2.1/GitHub and `OAUTH_KV`. These source implementations and the dry run do not mean a configured Worker is deployed.

The committed Worker config still needs a real KV namespace; provider keys, GitHub OAuth client/callback, secrets and deployment must be configured and verified separately. The Node entry now defaults to `~/.banyan-tree/store.json` (`BANYAN_STORE` overrides it), with learner `local` for stdio and no learner for HTTP unless explicitly set. Signed-out HTTP still reads its store, so the public demo uses a fresh isolated file rather than personal cached lessons. The Node tunnel is not an OAuth-enabled Worker deployment. Live generation, authenticated saving and deployed progress were not exercised by demo acceptance. `open_banyan` remains unimplemented; `build_roadmap` is implemented. See the [backend handoff](developer-handoff.md#research-backend-source-and-deployment-boundary).

`open_demo_view` stays fixed sample data. Its backend-dependent controls remain disabled even after the real handlers are added; no demo should silently execute a research lookup, save or learner event. Only Open Research View is installed in the private cloud plugin; the new tutor-source changes are not a cloud skill installation.

## Scope and remaining work

The local stdio package is **v0.2.0**; the existing private cloud plugin with the added view-opening skill is **v1.1.0**. They have separate release histories. Nothing was published to the public plugin directory, and the temporary tunnel is not permanent hosting. Both the server and tunnel processes must remain running for this connection to work.

Verified scope includes the initial five natural-language views and explicit skill invocation, the `57feb78` six-card/ASCII visual checks, and the final `10777e6` protocol recheck with the unchanged UI hash. Deployed live research, authenticated saves and personal progress, native desktop rendering, separate manual thread-entrypoint-menu launch and the complete tutor remain unverified. `build_roadmap` now exists; `open_banyan` remains pending. The paper-browser demo shows its interface without executing live search. Continue using the existing shell and [MCP contract](mcp-contract.md).

References: [Connect and test in ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt), [Cloudflare quick tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).
