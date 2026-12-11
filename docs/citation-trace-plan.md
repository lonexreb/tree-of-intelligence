# Citation tracing and AI mathematics corpus — proposal v1

Requested on 2026-12-10. The user approved the proposed full-text ingestion pilot and tracing design in this conversation after reviewing v1. The UI visibility fix is delivered in PR #16. The pilot follows that branch and implements the small, verified source set described below; approval does not imply that 5,000 papers or eighteenth-century full texts are already available. Continue through the existing branch/PR workflow without creating duplicate planning Issues.

## Approved pilot delivery

The pilot extracts versioned Transformer v7, GNMT v2 and Bahdanau v7 HTML, retaining source hashes, parser version, bibliography identifiers, counts and locators. It matches references by exact arXiv ID or unique normalized title against the existing corpus. Unmatched and undated references remain in the matching report. A stronger or tied unresolved reference stops continuation instead of allowing a weaker known reference to replace it.

`trace_lineage` now uses occurrence evidence with no global-citation fallback. It shows up to three matched references per main-path step and advances only through the strongest. Most other papers currently return a seed-only `missing-evidence` result. This is an intentional pilot limitation, not a claim that those papers have no references. Legacy labeled demos retain their fixed sample results.

See [pilot extraction and matching](../data/citation-pilot/README.md) and [pilot acceptance](citation-pilot-verification.md). Bulk corpus acquisition, historical coverage, provider budgets and a validated 5,000-work release remain later work.

## Confirmed requirements

- Keep paper titles readable and selected papers visibly highlighted, including roots near the bottom and narrow panels. Preserve the existing ASCII renderer and single host connection.
- At each step, show the three references cited most frequently **within that citing paper**. Continue the main path through the most frequently cited reference, repeating at the next paper.
- Target a corpus of exactly 5,000 distinct papers on AI and mathematics relevant to AI within 1760–2026. Include historical mathematical foundations with documented relevance, not arbitrary older physics papers just to extend a path.
- Trace toward the 1760 boundary using evidenced references. A desired boundary cannot guarantee that every paper has a known chain reaching it. Never add an invented citation or a decorative root presented as a paper.

## Audit of the current implementation

- `data/snapshot.json`: 4,876 distinct IDs and normalized titles; 4,869 dated works span 1930–2026, seven have null dates, and 307 have empty `top3RefIds` lists. Empty stored lists do not prove a paper has no bibliography.
- The importer requests 5,000 records before deduplication and does not refill afterward. It selects AI and computer-vision subfields, with no explicit historical mathematics collection or date-range validation.
- The snapshot retains only three references per work, selected by the referenced work's global `cited_by_count`. It contains no within-paper occurrence counts or full-text locators.
- `lineage.ts` uses global citation counts, expands all three branches for the first two levels, then one per branch. Default limits are 14 levels and 60 nodes, with a 1760 floor. This differs from showing three references at every main-path step and following only the strongest one.
- The UI renderer previously discarded ancestor titles in its final state, assumed at least 560 pixels of width, allowed colliding labels to run below the canvas, and put selected-paper actions over the roots. The accompanying fix addresses these presentation defects without claiming that the ingestion/tracing work is complete.

OpenAlex documents `referenced_works` as matched bibliography links and `cited_by_count` as the number of other works citing a work. Neither is a count of mentions inside a single citing paper: [Citations](https://help.openalex.org/data/works/citations/), [work attributes](https://help.openalex.org/data/works/attributes/). This proposal requires a separate full-text evidence source.

## Proposed delivery

### 1. Evidence-backed corpus ingestion

Choose openly accessible full text or a user-provided licensed corpus, using structured XML/TEI/HTML citation cross-references where possible. PDF extraction and OCR require a separate validation stage; do not assume a bibliography match supplies an occurrence count. Prototype on a small, verified set before a 5,000-paper run.

Store every reference, not just the current top three. For each citing work, record its source URL, version, content hash, parser version, extraction coverage, and each matched reference's occurrence locations. Count citation markers in the article body (including captions/footnotes where they are part of the scholarly text); exclude the bibliography entry itself. Expand a grouped citation to its constituent references and count each referenced work once per marker. Deduplicate duplicate extraction of the same location. Match canonical IDs using DOI/arXiv IDs first; ambiguous matches remain unresolved.

For each edge, retain the integer occurrence count and evidence locations. Label coverage as complete, partial, or unavailable. A missing count is unknown, not zero. Do not rank a partially extracted bibliography as though its top three were proven.

Create a relevance manifest covering AI and its mathematical foundations (probability, statistics, optimization, linear algebra, logic, information theory, and numerical methods). Each historical inclusion needs a source-backed connection to AI. Deduplicate preprint/published versions under one canonical work and continue acquisition until 5,000 eligible distinct works are validated. Quarantine undated and out-of-range records. Report actual count and actual earliest/latest years alongside the target window; do not label a collection as covering 1760 merely because its filter starts there.

### 2. Main-path traversal

For a work with complete occurrence evidence, filter to eligible, resolved references within the corpus and year window, sort by occurrence count descending, and show the top three. Normalize displayed weights over those three counts. Break ties deterministically by publication year, then stable canonical ID; explicitly mark a tied choice.

Advance only through the first-ranked reference. Other displayed references are selectable side leaves; they are not recursively expanded unless the user chooses to trace one. Preserve order of citation traversal, even when multiple papers have the same publication year. Exclude self-links and stop on a detected cycle.

Continue until reaching the 1760 boundary, a genuine end of references, unavailable/partial occurrence evidence, an out-of-corpus continuation, or a safety limit. Return distinct, visible stop reasons and a continuation cursor for resource limits. Depth, time, and node limits remain operational safeguards, not claims that the historical root was reached. Never silently fall back to global citation count for this mode.

### 3. Shared contract and presentation

Extend `shared/types.ts`, `web/src/payload.ts`, provider/cache schemas, fixtures, and tests together. Expose ranking basis, reference occurrence count, evidence coverage, corpus provenance, main-path stop reason, and continuation state. Version cache keys to prevent old globally weighted traces being reused as occurrence-weighted traces.

Keep `open_research_panel({})`, the canonical resource, demo aliases/markers, and the existing bridge. The ASCII view highlights the selected node and main path, labels side references, and shows exact ranking evidence in readable paper details. Preserve source links, teaching, learner markers, and disabled backend actions on demos.

## Acceptance

1. UI: long titles, narrow 360px panels, same-year papers, and many roots near 1760 remain selectable without clipped hit targets or overlapping labels. Selection is visible in both the trace and paper list; details do not cover the tree. Test keyboard navigation, resize, and reduced motion.
2. Ranking: a fixture where reference A has more global citations but B has more within-paper mentions selects B; three displayed weights sum to one. Compare extracted counts with manually annotated full text, including grouped citations, bibliography exclusion, duplicate markers, and missing text.
3. Traversal: each main-path step shows at most three references and expands only its strongest one. Verify ties, cycles, same-year references, unknown IDs, side leaves, and a real fixture reaching 1760. Missing evidence must stop with an honest partial result rather than fabricate a path.
4. Corpus: a reproducible report validates exactly 5,000 canonical eligible works, dates within 1760–2026, provenance, relevance, no duplicate versions, and occurrence-evidence coverage. Separately report missing references, out-of-corpus links, undated exclusions, and actual year distribution.
5. Integration: run build/typechecks, provider/traversal tests and browser checks; then rebuild/reinstall or deploy only with the required authorization. Refresh tools and use a new host conversation to verify the changed resource. Local previews do not establish installed-host acceptance.

## Dependencies and decisions before ingestion

- Whether the user already has the intended corpus or source files; otherwise approve the source-selection/pilot approach above.
- Confirm the proposed occurrence-count conventions and deterministic tie-breaker.
- A full-text provider and any required credentials, rights, rate limits, and spending budget must be established before a bulk run. No provider purchase or paid ingestion is included in the UI fix.
- Historical coverage and extraction quality determine how far real traces can go. Missing eighteenth-century citation evidence remains an explicit gap; it cannot be solved by changing the year label.

Deliver changes as reviewable PRs. Leave merge, deployment and publication to explicit authorization. Keep the current snapshot recoverable while building a separately versioned corpus; only switch the default after its validation report passes.
