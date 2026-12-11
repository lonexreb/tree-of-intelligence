# Citation-occurrence pilot acceptance

The user approved the pilot in [citation-trace-plan.md](citation-trace-plan.md) on 2026-12-10. This work follows the UI visibility fix in PR #16. It does not replace the snapshot, deploy a service, reinstall a plugin, or demonstrate a real citation chain to 1760.

## Evidence and matching

| Versioned source | Bibliography items | Structured markers | Target occurrences | References matched to current corpus |
| --- | ---: | ---: | ---: | ---: |
| [Transformer v7](https://arxiv.org/html/1706.03762v7) | 40 | 63 | 76 | 22 |
| [GNMT v2](https://arxiv.org/html/1609.08144v2) | 45 | 85 | 105 | 19 |
| [Bahdanau v7](https://arxiv.org/html/1409.0473v7) | 29 | 51 | 62 | 16 |

Extraction artifacts preserve version, SHA-256, parser version and citation locators. Independent flat citation-marker scans agreed with each extracted per-reference count. This verifies structured HTML extraction, not PDF equivalence or unmarked prose mentions. Exact arXiv IDs and unique normalized titles resolve references against the unchanged snapshot; ambiguous or absent matches remain explicit gaps. See [reproduction instructions](../data/citation-pilot/README.md).

## Observed traversal

Transformer displays GNMT (8 mentions), Convolutional Sequence to Sequence Learning (8), and Bahdanau (5). Weights are normalized over these three: 8/21, 8/21, 5/21. GNMT wins the tied strongest count by earlier publication year. Only GNMT continues the main path; the other references remain side leaves.

GNMT has two unmatched references with 12 mentions each, exceeding its best matched count. The trace therefore stops with `out-of-corpus` at GNMT in 2016 rather than following a weaker matched reference. The result has four nodes; Bahdanau is the oldest displayed side leaf (2014), distinct from the main path's endpoint (2016). Missing occurrence evidence, including for Adam, returns a seed-only `missing-evidence` result. Global citation counts are never substituted.

## Automated checks

- `npm run test:data`: 12 extraction and identity-matching tests passed.
- `npm test`: build, server/web typechecks, skill-map and frontend shape checks passed; 49 server tests and 69 browser tests passed.
- Protocol coverage exercises the real bundled pilot over stdio and HTTP, including the trace resource alias and shared HTML/CSP. Traversal coverage includes ties, corpus gaps, missing/partial evidence, cycles, node/depth limits and a synthetic 1760 boundary.
- Browser coverage includes 360px and 900px panels, evidence counts and links, selected-paper details, stop explanations, and horizontal overflow. Existing demo, lesson, video and shell checks remain passing.
- `git diff --check` passed.

## Computer inspection and requested screenshot

Chrome's local preview at `http://127.0.0.1:3014/` was inspected through Computer. Searching for Attention Is All You Need and choosing Trace displayed the real pilot's 8/8/5 counts, source version and tied-count labels. Selecting GNMT updated the pinned full title, selected list row and evidence panel to 19 matched / 26 excluded references, up to 12 mentions, with no outgoing references at the stop.

The requested root-selection screenshot was separately captured from PR #16's labeled sample at `http://127.0.0.1:3013/?fixture=trace`: Bayes is selected in the canvas and paper list, with its full title pinned above the tree. The screenshot is a local chat artifact; it is not proof that the installed host has refreshed.

## Remaining scale-up work

The corpus remains **4,876 distinct works**: 4,869 dated records spanning **1930–2026**, plus seven undated records. Only the three sources above have bundled occurrence evidence. Historical AI-math acquisition, broader identity resolution, PDF/OCR validation, a relevance manifest, exact 5,000-work validation, and resource-limit continuation cursors remain later work. The 1760 boundary is a target and a synthetic test case, not demonstrated historical coverage. Installed-host acceptance requires an authorized rebuild/reinstall or deployment, tool refresh and a new conversation.
