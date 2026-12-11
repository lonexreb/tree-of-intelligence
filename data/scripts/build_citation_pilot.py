"""Match structured citation extractions to the existing corpus without fuzzy IDs.

No network calls or source-text redistribution. Unmatched references stay visible
in the report and are excluded from the explicitly corpus-scoped pilot ranking.
"""
import hashlib
import json
from pathlib import Path
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[2]


def normalized(value):
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", ascii_value.lower())


def build(snapshot_bytes, extractions):
    rows = json.loads(snapshot_bytes)["works"]
    by_title, by_arxiv = {}, {}
    for row in rows:
        by_title.setdefault(normalized(row["title"]), []).append(row)
        if row.get("arxivId"):
            by_arxiv.setdefault(row["arxivId"], []).append(row)
    works, report = {}, []
    for extraction in extractions:
        references, matches = [], []
        coverage = extraction["coverage"]
        if coverage == "unavailable":
            continue
        for ref in extraction["references"]:
            arxiv = ref["identifiers"].get("arxivId")
            candidates = by_arxiv.get(arxiv, []) if arxiv else []
            method = "exact-arxiv"
            if not candidates:
                candidates = by_title.get(normalized(ref["title"]), [])
                method = "normalized-title"
            match = candidates[0] if len(candidates) == 1 else None
            eligible = bool(match and isinstance(match["year"], int) and 1760 <= match["year"] <= 2026)
            matches.append({"referenceId": ref["referenceId"], "title": ref["title"], "count": ref["count"],
                            "matchedId": match["id"] if match else None,
                            "status": method if eligible else "undated-or-out-of-range" if match else "unmatched-current-corpus"})
            if eligible:
                references.append({"id": match["id"], "count": ref["count"],
                                   "locators": [f'{loc["anchor"]}::cite-{loc["marker"]}' for loc in ref["locations"]]})
        works[extraction["paperId"]] = {
            **{key: extraction[key] for key in ["sourceUrl", "sourceVersion", "sha256", "parserVersion"]},
            "coverage": coverage, "references": references,
            "excludedReferences": len(matches) - len(references),
            "excludedMaxCount": max((item["count"] for item in matches if item["status"] not in ("exact-arxiv", "normalized-title")), default=0),
        }
        report.append({"paperId": extraction["paperId"], "structuredCoverage": coverage,
                       "referenceCount": len(matches), "occurrenceCount": sum(ref["count"] for ref in extraction["references"]),
                       "matchedReferences": len(references), "matches": matches})
    return {"schemaVersion": 1, "rankingScope": "matched-current-corpus", "corpusSha256": hashlib.sha256(snapshot_bytes).hexdigest(),
            "corpusWorks": len(rows), "works": works, "matchingReport": report}


if __name__ == "__main__":
    directory = ROOT / "data/citation-pilot"
    sources = sorted(directory.glob("*-extraction.json"))
    if not sources:
        raise SystemExit("No citation extractions found")
    output = build((ROOT / "data/snapshot.json").read_bytes(), [json.loads(path.read_text()) for path in sources])
    (directory / "evidence.json").write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n")
    for row in output["matchingReport"]:
        print(f'{row["paperId"]}: {row["occurrenceCount"]} occurrences; {row["matchedReferences"]}/{row["referenceCount"]} references matched to current corpus')
