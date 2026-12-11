# Structured citation-occurrence pilot

The extraction files were generated from publicly accessible, versioned arXiv
HTML. They contain bibliography metadata and citation locations, not article
body text.

## Reproduce

Download that exact HTML to a temporary location, then run:

```sh
python3 data/scripts/extract_citations.py /tmp/banyan-attention-1706.03762v7.html \
  --paper-id W2626778328 \
  --source-url https://arxiv.org/html/1706.03762v7 \
  --source-version 1706.03762v7 \
  --output data/citation-pilot/attention-extraction.json
python3 -m unittest discover -s data/tests -p 'test_extract_citations.py' -v
```

The checked extraction's source SHA-256 is
`b87e9eb92f31d614da88531928855d0a521ea20b2c9d437ddf8ba89a1c2e311b`.
HTML assets or the host's conversion output may change even for a fixed paper
version; compare the content hash before claiming the same source was used.

The additional inputs are [GNMT v2](https://arxiv.org/html/1609.08144v2)
(`W2525778437`, `gnmt-extraction.json`) and
[Bahdanau v7](https://arxiv.org/html/1409.0473v7)
(`W2133564696`, `bahdanau-extraction.json`). Their unversioned HTML header links
identified these versions explicitly; the extraction used subsequently downloaded
version-specific URLs. Use the same command with the corresponding file,
paper ID, URL, version and output. Every JSON file includes its source hash.

## Counting rule and scope

- One occurrence per bibliography target in each structured citation marker.
- Duplicate links to the same target within one grouped marker count once;
  separate markers in the same paragraph remain separate occurrences.
- Citation markers in captions and notes are included. Bibliography entries,
  navigation, scripts/styles and explicitly hidden duplicates are excluded.
- Each location records the closest HTML anchor and the marker's one-based ordinal
  across the article's eligible citation markers. An anchor can contain multiple
  markers; its ordinal distinguishes them.
- `complete` means all structured markers in this one LaTeXML document were
  resolved to bibliography items without detected parser/conversion issues. It
  does **not** mean all prose mentions were detected, PDF/HTML equivalence was
  verified, or bibliography items were matched to canonical OpenAlex works.
- Unsupported/missing documents are `unavailable`; malformed HTML, duplicate IDs,
  dangling targets, missing locators and visible LaTeXML errors mark extraction
  `partial`. Partial counts must not silently be used as a proven ranking.
- Bibliography titles use an explicit `ltx_bib_title` if supplied, otherwise the
  second `ltx_bibblock`, matching this pilot's rendering. Identifier extraction
  preserves only explicitly printed arXiv IDs/DOIs; title matching and identity
  resolution belong to a separate audited stage.

## Observed result

The Transformer source contains **63 structured citation markers**, **76 target occurrences**
and **40 bibliography items**, all cited at least once. The highest counts are:

| Bibliography target | Reference | Occurrences |
| --- | --- | ---: |
| `bib.bib9` | Convolutional sequence to sequence learning | 8 |
| `bib.bib38` | Google's neural machine translation system | 8 |
| `bib.bib2` | Neural machine translation by jointly learning to align and translate | 5 |
| `bib.bib37` | Grammar as a foreign language | 5 |
| `bib.bib18` | Neural machine translation in linear time | 4 |

The other pilot sources produced:

| Source | Bibliography items | Structured markers | Target occurrences |
| --- | ---: | ---: | ---: |
| GNMT v2 | 45 | 85 | 105 |
| Bahdanau v7 | 29 | 51 | 62 |

GNMT's most frequent targets are *Addressing the rare word problem in neural
machine translation* and *Deep recurrent models with fast-forward connections
for neural machine translation*, tied at 12 occurrences. Bahdanau's most frequent
targets are *Learning phrase representations using RNN encoder-decoder for
statistical machine translation* and *Sequence to sequence learning with neural
networks*, tied at 11. These ties need the traversal's deterministic rule; global
citation counts are not substituted.

Independent flat `<cite>`/target scans of all three sources produced the
same per-reference counts. Ten tests use original synthetic examples for grouped
citations, repeated markers, nested markers, captions/notes, bibliography
exclusion, missing targets, hidden duplicates, malformed HTML and metadata
validation. This is an extraction pilot, not a 5,000-paper corpus or evidence that
a historical chain reaches 1760.

## Match and integrate

Run `python3 data/scripts/build_citation_pilot.py` to rebuild `evidence.json`
from the checked extraction files and `data/snapshot.json`. Run
`npm run test:data` for all 12 extraction/matching checks. The generated file
records the snapshot's SHA-256 and 4,876-work count so a corpus change requires
an explicit regeneration and verification.

Matching uses an exact arXiv identifier or a unique normalized title; no fuzzy
title match is promoted to a canonical ID. Transformer matches 22/40 references,
GNMT 19/45, and Bahdanau 16/29. The matching report retains unmatched reference
titles and counts. `excludedMaxCount` prevents a stronger or tied unresolved
reference from being silently replaced by a weaker matched continuation.

The server loads these three evidence records, shows up to three corpus-matched
references at each main-path step, and follows only the strongest. Transformer
displays counts 8/8/5 and follows GNMT; GNMT then stops because its two strongest
references (12 mentions each) are unmatched. Other papers without evidence stop
explicitly. Fixed demo fixtures retain their sample behavior. See
[pilot acceptance](../../docs/citation-pilot-verification.md) for validation and
remaining scale-up work.
