"""Original synthetic examples; no article full text is checked in."""
import importlib.util
from pathlib import Path
import sys
import unittest

MODULE = Path(__file__).resolve().parents[1] / "scripts" / "extract_citations.py"
SPEC = importlib.util.spec_from_file_location("extract_citations", MODULE)
extractor = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = extractor
SPEC.loader.exec_module(extractor)

META = {"paper_id": "W2626778328", "source_url": "https://arxiv.org/html/1706.03762v7", "source_version": "1706.03762v7"}
BIB = '''<section class="ltx_bibliography" id="bib"><ul>
<li class="ltx_bibitem" id="bib.a"><span class="ltx_bibblock">A. Author.</span><span class="ltx_bibblock">First title.</span><span class="ltx_bibblock">arXiv:1607.06450</span></li>
<li class="ltx_bibitem" id="bib.b"><span class="ltx_bibblock">B. Author.</span><span class="ltx_bibblock">Second title.</span><span class="ltx_bibblock"><a href="https://doi.org/10.1234/example">DOI</a></span></li>
</ul></section>'''


def parse(body, bib=BIB):
    return extractor.extract(f'<html><body><article class="ltx_document">{body}{bib}</article></body></html>'.encode(), **META)


def counts(result):
    return {r["referenceId"]: r["count"] for r in result["references"]}


class ExtractionTests(unittest.TestCase):
    def test_grouped_target_deduplication_and_distinct_markers(self):
        result = parse('''<p id="p1"><cite class="ltx_cite"><a href="#bib.a">1</a><span><a href="#bib.a">1 again</a><a href="#bib.b">2</a></span></cite>
          <cite class="ltx_cite"><a href="#bib.a">1</a></cite></p>''')
        self.assertEqual(result["coverage"], "complete")
        self.assertEqual(counts(result), {"bib.a": 2, "bib.b": 1})
        self.assertEqual(result["references"][0]["locations"], [{"anchor": "p1", "marker": 1}, {"anchor": "p1", "marker": 2}])
        self.assertEqual(result["references"][0]["identifiers"], {"arxivId": "1607.06450"})
        self.assertEqual(result["references"][1]["identifiers"], {"doi": "10.1234/example"})
        self.assertEqual(len(result["sha256"]), 64)

    def test_bibliography_markers_are_excluded(self):
        bib = BIB.replace("First title.", 'First title.<cite class="ltx_cite"><a href="#bib.b">2</a></cite>')
        result = parse('<p id="p1"><cite class="ltx_cite"><a href="#bib.a">1</a></cite></p>', bib)
        self.assertEqual(counts(result), {"bib.a": 1, "bib.b": 0})

    def test_nested_cite_caption_and_footnote(self):
        result = parse('''<figure><figcaption id="cap"><cite class="ltx_cite"><span class="ltx_cite"><a href="#bib.a">1</a></span></cite></figcaption></figure>
          <span class="ltx_note" id="note"><cite class="ltx_cite"><a href="#bib.a">1</a></cite></span>''')
        self.assertEqual(counts(result), {"bib.a": 2, "bib.b": 0})
        self.assertEqual([p["anchor"] for p in result["references"][0]["locations"]], ["cap", "note"])

    def test_dangling_and_nonlocal_targets_mark_partial(self):
        result = parse('''<p id="p"><cite class="ltx_cite"><a href="#bib.a">1</a><a href="#bib.missing">?</a><a href="https://example.com/#bib.b">2</a></cite></p>''')
        self.assertEqual(result["coverage"], "partial")
        self.assertEqual(counts(result), {"bib.a": 1, "bib.b": 0})
        self.assertTrue(any("Unresolved bibliography" in issue for issue in result["issues"]))
        self.assertTrue(any("nonlocal" in issue for issue in result["issues"]))

    def test_missing_article_and_markers_are_unavailable(self):
        self.assertEqual(parse("")["coverage"], "unavailable")
        self.assertEqual(extractor.extract(b"<html><body>Abstract only</body></html>", **META)["coverage"], "unavailable")

    def test_malformed_html_and_duplicate_ids_mark_partial(self):
        result = parse('<p id="p"><cite class="ltx_cite"><a href="#bib.a">1</a></p><p id="p"></p>')
        self.assertEqual(result["coverage"], "partial")
        self.assertTrue(any("Unclosed" in issue for issue in result["issues"]))
        self.assertTrue(any("Duplicate" in issue for issue in result["issues"]))

    def test_hidden_navigation_duplicates_not_counted(self):
        result = parse('''<nav id="toc"><cite class="ltx_cite"><a href="#bib.a">1</a></cite></nav>
          <p id="p"><cite class="ltx_cite"><a href="#bib.a">1</a></cite></p>
          <div hidden id="hidden"><cite class="ltx_cite"><a href="#bib.a">1</a></cite></div>
          <div aria-hidden="true" id="accessible"><cite class="ltx_cite"><a href="#bib.a">1</a></cite></div>''')
        self.assertEqual(counts(result)["bib.a"], 1)

    def test_bare_structured_reference_has_own_location(self):
        result = parse('<p id="p"><a href="#bib.a">1</a> and <a href="#bib.a">1</a></p>')
        self.assertEqual(counts(result)["bib.a"], 2)

    def test_conversion_error_and_missing_locator_mark_partial(self):
        result = parse('<cite class="ltx_cite"><a href="#bib.a">1</a></cite><span class="ltx_ERROR">?</span>')
        self.assertEqual(result["coverage"], "partial")
        self.assertTrue(any("stable ancestor" in issue for issue in result["issues"]))
        self.assertTrue(any("LaTeXML reports" in issue for issue in result["issues"]))

    def test_reject_mismatched_or_unsafe_source_metadata(self):
        for field, value in [("paper_id", "not-an-id"), ("source_version", "1706.03762"), ("source_url", "http://arxiv.org/html/1706.03762v7"), ("source_url", "https://arxiv.org/html/1706.03762v6"), ("source_url", "https://example.com/html/1706.03762v7")]:
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                extractor.extract(b"", **{**META, field: value})


if __name__ == "__main__":
    unittest.main()
