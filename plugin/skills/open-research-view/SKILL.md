---
name: open-research-view
description: "Open the animated Tree of Intelligence or trace the published citations of a named research paper. Use for requests such as 'show the knowledge tree', 'trace the roots of BERT', or '打开知识树'."
---

# Open the research tree

- If the user names a paper or gives an arXiv, DOI, or OpenAlex identifier, call
  `trace_lineage({paper: ...})` with the title or identifier as given. The result
  contains the citation graph and the UI resource for the animated tree.
- If the user asks to open the tree without naming a paper, call
  `open_research_panel({})`. It opens on a saved trace of *Attention Is All You
  Need*, and the user can enter a different paper.
- For a topical request without a clear paper, call `search_papers` and let the
  user choose from plausible matches before tracing.
- Use `open_demo_view` only for an explicitly requested fixed sample. The
  supported sample names are `trace`, `cards`, `roadmap`, `path`, and `tree`.
  Refer to the result as sample data.

Summarize the result using the paper titles and dates in the tool response. Let
the host display the UI when available. Claim that the animation rendered only
when you can observe it. If the trace fails, relay the tool's error and ask for
an exact title or identifier when appropriate.
