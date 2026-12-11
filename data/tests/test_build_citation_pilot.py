import importlib.util
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("builder", Path(__file__).resolve().parents[1] / "scripts/build_citation_pilot.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class MappingTests(unittest.TestCase):
    def test_unmatched_stronger_reference_remains_a_blocker(self):
        corpus = json.dumps({"works": [{"id": "W1", "title": "Known paper", "year": 2014}]}).encode()
        extraction = {"paperId": "W2", "sourceUrl": "https://arxiv.org/html/1706.03762v7", "sourceVersion": "1706.03762v7", "sha256": "a"*64, "parserVersion": "test", "coverage": "complete", "references": [
            {"referenceId": "a", "title": "Known paper.", "identifiers": {}, "count": 1, "locations": [{"anchor": "p", "marker": 1}]},
            {"referenceId": "b", "title": "Unmatched paper", "identifiers": {}, "count": 3, "locations": [{"anchor": "p", "marker": i} for i in range(2, 5)]},
        ]}
        result = builder.build(corpus, [extraction])
        record = result["works"]["W2"]
        self.assertEqual(record["references"][0]["id"], "W1")
        self.assertEqual(record["excludedReferences"], 1)
        self.assertEqual(record["excludedMaxCount"], 3)
        self.assertIsNone(result["matchingReport"][0]["matches"][1]["matchedId"])

    def test_ambiguous_title_and_undated_records_are_excluded(self):
        corpus = json.dumps({"works": [{"id": "W1", "title": "Same", "year": 2014}, {"id": "W2", "title": "Same", "year": 2015}, {"id": "W3", "title": "Undated", "year": None}]}).encode()
        extraction = {"paperId": "W4", "sourceUrl": "https://arxiv.org/html/1706.03762v7", "sourceVersion": "1706.03762v7", "sha256": "a"*64, "parserVersion": "test", "coverage": "complete", "references": [
            {"referenceId": name, "title": name, "identifiers": {}, "count": 1, "locations": [{"anchor": "p", "marker": i}]} for i, name in enumerate(["Same", "Undated"], 1)
        ]}
        result = builder.build(corpus, [extraction])["works"]["W4"]
        self.assertEqual(result["references"], [])
        self.assertEqual(result["excludedReferences"], 2)

if __name__ == "__main__":
    unittest.main()
