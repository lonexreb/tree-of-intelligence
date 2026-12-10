---
name: open-research-view
description: "Open or switch Tree of Intelligence's side-panel views: ASCII knowledge tree, cards, roadmap, study path/progress, or paper browser. Use for view requests such as 'show the tree', 'open cards', '打开知识树', '切换卡片', or an explicit open-research-view invocation. The current demo uses fixed sample data; it does not research an arbitrary paper or start tutoring."
---

# Open a research view

Open the user's requested view through the Tree of Intelligence MCP server. Follow
the user's explicit choices. A request to see a view does not imply consent to an
ongoing quiz or teaching session.

## Select the view

| User intent | `view` argument |
| --- | --- |
| ASCII animation, knowledge tree, paper lineage, 知识树, 动画树 | `trace` |
| Learning cards, micro-lesson cards, 卡片 | `cards` |
| Learning roadmap, topic roadmap, 学习路线图 | `roadmap` |
| Study path, skill map, learning progress, 学习路径, 学习进度 | `path` |
| Paper browser, library, search/list view, 论文列表 | `tree` |

“Tree” ordinarily means the animated knowledge tree (`trace`). The internal `tree`
view is the paper search/list shell; it is not the whole-snapshot ASCII tree.
If no view is specified or inferable, ask one short question listing the choices.

## Open it with MCP

1. Call the available Tree of Intelligence `open_demo_view` tool once with the
   selected `view`, for example `{"view":"cards"}`. Use the tool's actual host
   namespace when required. Do not send paper names, freeform prompts, or extra
   arguments: this tool accepts only the five view names above.
2. The tool returns structured view data and the shared UI resource. Let the host
   display the existing side panel; do not generate a replacement webpage or draw
   substitute cards in chat.
3. On success, say briefly which **demo** view was requested and that it uses
   bundled sample data. Do not claim visual inspection or successful rendering
   unless you can actually observe it. Report a failed tool call accurately.
4. If the user wants a different view, call the same tool with the new value. The
   panel also has view buttons. Refresh repeats the selected demo view.

The fixture titles and contents are fixed. If the user names a different paper or
asks for personal progress, explain that this demo cannot provide that result.
Never relabel a sample as analysis of their paper, current research, or their saved
learning history. The paper browser demonstrates its UI only; live search and
saving require the separate research backend.

If `open_demo_view` is unavailable, explain that the plugin connection needs its
current tools loaded. Do not invent a successful call, silently substitute a local
HTML preview, or invoke unimplemented research tools. The empty workspace remains
available through `open_research_panel({})` when that tool is present.

## Direct invocation examples

The user can select this installed skill in a host's skill picker, or name it in
their request. Picker and mention syntax depend on the host; do not promise a
universal slash command.

- “Use open-research-view to show cards.” → `open_demo_view({"view":"cards"})`
- “用 open-research-view 打开知识树。” → `open_demo_view({"view":"trace"})`
- “Show the demo learning roadmap.” → `open_demo_view({"view":"roadmap"})`
- “Show the sample study progress.” → `open_demo_view({"view":"path"})`
- “Open the paper browser demo.” → `open_demo_view({"view":"tree"})`

The skill must be installed as part of the plugin package. Registering an MCP URL
alone exposes tools but does not upload this skill.
