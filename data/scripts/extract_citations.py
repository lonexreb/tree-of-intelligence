#!/usr/bin/env python3
"""Extract structured LaTeXML body citations, not global citation counts.

No network requests and no third-party dependencies. Only reference metadata,
counts and source locators are emitted; the article's prose is not reproduced.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

PARSER_VERSION = "latexml-citations-1"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}


@dataclass
class Node:
    tag: str
    attrs: dict[str, str]
    parent: Node | None = None
    children: list[Node | str] = field(default_factory=list)

    def has_class(self, name: str) -> bool:
        return name in self.attrs.get("class", "").split()

    def walk(self):
        yield self
        for child in self.children:
            if isinstance(child, Node):
                yield from child.walk()

    def text(self) -> str:
        return "".join(child.text() if isinstance(child, Node) else child for child in self.children)

    def ancestors(self):
        node: Node | None = self
        while node is not None:
            yield node
            node = node.parent


class Document(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root", {})
        self.stack = [self.root]
        self.issues: list[str] = []

    def handle_starttag(self, tag, attrs):
        node = Node(tag, {key: value or "" for key, value in attrs}, self.stack[-1])
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        match = next((i for i in range(len(self.stack) - 1, 0, -1) if self.stack[i].tag == tag), None)
        if match is None:
            self.issues.append(f"Unmatched closing HTML tag: {tag}")
            return
        if match != len(self.stack) - 1:
            self.issues.append(f"Unclosed HTML element before closing {tag}")
        del self.stack[match:]

    def handle_data(self, data):
        self.stack[-1].children.append(data)

    def finish(self):
        self.close()
        if len(self.stack) > 1:
            self.issues.append("HTML ended with unclosed elements")


def normalize(text: str) -> str:
    return " ".join(text.split())


def excluded(node: Node) -> bool:
    return any(
        n.has_class("ltx_bibliography") or n.has_class("ltx_bibitem")
        or n.tag in {"script", "style", "nav"}
        or "hidden" in n.attrs or n.attrs.get("aria-hidden") == "true"
        or re.search(r"(?:^|;)\s*display\s*:\s*none\s*(?:;|$)", n.attrs.get("style", ""), re.I)
        for n in node.ancestors()
    )


def validate_metadata(paper_id: str, source_url: str, source_version: str):
    if not re.fullmatch(r"W\d+", paper_id):
        raise ValueError("paper-id must be an OpenAlex short work ID")
    if not re.fullmatch(r"(?:\d{4}\.\d{4,5}|[a-z.-]+/\d{7})v\d+", source_version):
        raise ValueError("source-version must be a versioned arXiv ID")
    source = urlsplit(source_url)
    if source.scheme != "https" or source.username or source.password or source.port or source.query or source.fragment:
        raise ValueError("source-url must be an HTTPS document URL without credentials, query, or fragment")
    if source.hostname not in {"arxiv.org", "ar5iv.labs.arxiv.org", "ar5iv.org"}:
        raise ValueError("this pilot supports only arXiv/AR5IV LaTeXML HTML sources")
    if source.path != f"/html/{source_version}":
        raise ValueError("source-url must identify the same version as source-version")


def identifiers(item: Node) -> dict[str, str]:
    content = item.text() + " " + " ".join(n.attrs.get("href", "") for n in item.walk())
    found: dict[str, str] = {}
    arxiv = re.search(r"(?:arxiv(?:\.org/(?:abs|pdf)/|:\s*)|abs/)(\d{4}\.\d{4,5}|[a-z.-]+/\d{7})(?:v\d+)?", content, re.I)
    if arxiv:
        found["arxivId"] = arxiv.group(1)
    doi = re.search(r"(?:doi(?:\.org/|:\s*))(10\.\d{4,9}/[^\s<>\"]+)", content, re.I)
    if doi:
        found["doi"] = doi.group(1).rstrip(".,;)")
    return found


def extract(data: bytes, *, paper_id: str, source_url: str, source_version: str) -> dict:
    validate_metadata(paper_id, source_url, source_version)
    document = Document()
    document.feed(data.decode("utf-8", errors="strict"))
    document.finish()
    issues = list(document.issues)
    articles = [n for n in document.root.walk() if n.tag == "article" and n.has_class("ltx_document")]
    references: dict[str, dict] = {}
    if len(articles) != 1:
        issues.append("Expected exactly one LaTeXML article document")
    article = articles[0] if len(articles) == 1 else None
    nodes = list(article.walk()) if article else []
    ids: set[str] = set()
    for node in nodes:
        identity = node.attrs.get("id")
        if identity:
            if identity in ids:
                issues.append(f"Duplicate HTML ID: {identity}")
            ids.add(identity)
        if node.has_class("ltx_ERROR") or node.has_class("ltx_missing"):
            issues.append("LaTeXML reports an error or missing element in the article")
        if not node.has_class("ltx_bibitem"):
            continue
        reference_id = node.attrs.get("id")
        if not reference_id:
            issues.append("Bibliography item has no target ID")
            continue
        if reference_id in references:
            continue  # Already marked partial above; never multiply duplicate items.
        title_node = next((n for n in node.walk() if n.has_class("ltx_bib_title")), None)
        blocks = [n for n in node.walk() if n.has_class("ltx_bibblock")]
        title = normalize(title_node.text()) if title_node else normalize(blocks[1].text()) if len(blocks) >= 2 else ""
        if not title:
            issues.append(f"Bibliography title not found: {reference_id}")
        references[reference_id] = {"referenceId": reference_id, "title": title, "identifiers": identifiers(node), "count": 0, "locations": []}
    if not references:
        issues.append("No structured bibliography items found")

    markers: list[Node] = []
    for node in nodes:
        if excluded(node):
            continue
        if node.has_class("ltx_cite") and not any(n.has_class("ltx_cite") for n in list(node.ancestors())[1:]):
            markers.append(node)
        elif node.tag == "a" and not any(n.has_class("ltx_cite") for n in node.ancestors()):
            href = node.attrs.get("href", "")
            if href.startswith("#") and unquote(href[1:]) in references:
                # Structured reference link without a cite wrapper still has a
                # distinct source location; do not silently lose it.
                markers.append(node)
    for marker_index, marker in enumerate(markers, 1):
        anchor = next((n.attrs["id"] for n in marker.ancestors() if n.attrs.get("id")), "")
        if not anchor:
            issues.append(f"Citation marker {marker_index} lacks a stable ancestor anchor")
        targets: set[str] = set()
        for link in marker.walk():
            if link.tag != "a" or excluded(link):
                continue
            href = link.attrs.get("href", "")
            if not href.startswith("#"):
                issues.append(f"Citation marker {marker_index} has a nonlocal reference target")
                continue
            target = unquote(href[1:])
            if target not in references:
                issues.append(f"Unresolved bibliography target at citation marker {marker_index}: {target}")
                continue
            targets.add(target)
        if not targets:
            issues.append(f"Citation marker {marker_index} has no resolved bibliography target")
        for target in sorted(targets):
            references[target]["locations"].append({"anchor": anchor, "marker": marker_index})
    for reference in references.values():
        reference["count"] = len(reference["locations"])
    if not markers:
        issues.append("No structured citation markers found")
    coverage = "unavailable" if not article or not references or not markers else "partial" if issues else "complete"
    return {
        "schemaVersion": 1, "paperId": paper_id, "sourceUrl": source_url,
        "sourceVersion": source_version, "sha256": hashlib.sha256(data).hexdigest(),
        "parserVersion": PARSER_VERSION, "coverage": coverage,
        "issues": list(dict.fromkeys(issues)), "references": list(references.values()),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("--paper-id", required=True)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--source-version", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    try:
        result = extract(args.html.read_bytes(), paper_id=args.paper_id, source_url=args.source_url, source_version=args.source_version)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"coverage": result["coverage"], "references": len(result["references"]), "occurrences": sum(r["count"] for r in result["references"]), "issues": result["issues"]}))


if __name__ == "__main__":
    main()
