import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, rankedRefs, trace } from "../src/lineage.ts";
import type { Papers, Work } from "../src/papers.ts";

const paper = (id: string, year: number, citedBy = 0, inSnapshot = true) => ({ id, title: id, year, citedBy, url: "https://example.org/" + id, inSnapshot });
const evidence = (counts: Record<string, number>, excludedReferences = 0): NonNullable<Work["citationEvidence"]> => ({
  sourceUrl: "https://example.org/full-text", sourceVersion: "v1", sha256: "a".repeat(64), parserVersion: "test-1",
  coverage: "complete", excludedReferences,
  references: Object.entries(counts).map(([id, count]) => ({ id, count, locators: Array.from({ length: count }, (_, i) => `paragraph-${id}#marker-${i + 1}`) })),
});
const work = (id: string, year: number, counts?: Record<string, number>, citedBy = 0): Work => ({
  paper: paper(id, year, citedBy), refs: Object.keys(counts ?? {}),
  ...(counts ? { citationEvidence: evidence(counts) } : {}),
});
const provider = (graph: Record<string, Work>) => ({
  works: async (ids: string[]) => new Map(ids.filter(id => graph[id]).map(id => [id, graph[id]])),
}) as unknown as Papers;

// All data here is synthetic: S's popular reference A is cited less often within S than B.
const makeGraph = (): Record<string, Work> => ({
  S: work("S", 2017, { A: 3, B: 8, C: 2, D: 1 }),
  A: work("A", 2015, { SIDE: 100 }, 100000),
  B: work("B", 2016, { E: 7, F: 2, G: 1 }, 2),
  C: work("C", 2012, {}, 50000),
  D: work("D", 2010, {}),
  SIDE: work("SIDE", 1800, {}),
  E: work("E", 1998, { ROOT: 4 }),
  F: work("F", 1990, { SIDE: 20 }),
  G: work("G", 1950, {}),
  ROOT: work("ROOT", 1760, {}),
});

test("occurrence spine shows three references at each hop and expands only the strongest", async () => {
  const graph = makeGraph(), result = await trace(provider(graph), graph.S);
  assert.deepEqual(result.mainLine, ["S", "B", "E", "ROOT"]);
  assert.deepEqual(result.nodes.map(node => node.id).sort(), ["A", "B", "C", "E", "F", "G", "ROOT", "S"]);
  assert.deepEqual(result.edges.filter(edge => edge.from === "S").map(edge => edge.to), ["B", "A", "C"]);
  assert.deepEqual(result.edges.filter(edge => edge.from === "B").map(edge => edge.to), ["E", "F", "G"]);
  assert.ok(!result.edges.some(edge => edge.from === "A" || edge.from === "F"));
  assert.equal(result.rankingBasis, "in-paper-occurrences");
  assert.equal(result.yearFloor, 1760);
  assert.equal(result.stopPaperId, "ROOT");
  assert.equal(result.stoppedBecause, "year-floor");
  assert.equal(result.oldestYear, 1760);
  for (const from of ["S", "B", "E"]) {
    assert.ok(Math.abs(result.edges.filter(edge => edge.from === from).reduce((sum, edge) => sum + edge.weight, 0) - 1) < 1e-12);
  }
  const strongest = result.edges[0];
  assert.equal(strongest.occurrences, 8);
  assert.equal(strongest.evidence?.sourceVersion, "v1");
  assert.equal(strongest.evidence?.locators.length, 8);
});

test("lesson reference lookup remains global-citation-ranked and distinct from trace weighting", async () => {
  const graph = makeGraph();
  assert.deepEqual((await rankedRefs(provider(graph), graph.S)).map(ref => ref.id), ["A", "C", "B", "D"]);
});

test("ties prefer oldest year then stable ID and are visible on edges", async () => {
  const graph = { S: work("S", 2020, { Z: 8, A: 8, B: 8 }), Z: work("Z", 2017, {}), A: work("A", 2016, {}), B: work("B", 2016, {}) };
  const result = await trace(provider(graph), graph.S);
  assert.deepEqual(result.edges.map(edge => edge.to), ["A", "B", "Z"]);
  assert.deepEqual(result.mainLine, ["S", "A"]);
  assert.ok(result.edges.every(edge => edge.tied === true));
  assert.equal(result.stoppedBecause, "no-references");
});

test("missing and partial full-text evidence stop without global-citation fallback", async () => {
  for (const state of ["missing", "partial"] as const) {
    const graph = makeGraph();
    if (state === "missing") delete graph.B.citationEvidence;
    else graph.B.citationEvidence!.coverage = "partial";
    const result = await trace(provider(graph), graph.S);
    assert.deepEqual(result.mainLine, ["S", "B"]);
    assert.equal(result.stopPaperId, "B");
    assert.equal(result.stoppedBecause, state === "missing" ? "missing-evidence" : "partial-evidence");
    assert.ok(result.edges.every(edge => edge.from === "S"));
  }
});

test("a seed without occurrence evidence returns one paper and an explicit missing-evidence stop", async () => {
  const seed = work("S", 2017);
  seed.refs = ["A"];
  const result = await trace(provider({ S: seed, A: work("A", 1900, {}, 100000) }), seed);
  assert.deepEqual(result.mainLine, ["S"]);
  assert.deepEqual(result.edges, []);
  assert.equal(result.stoppedBecause, "missing-evidence");
});

test("invalid occurrence evidence cannot establish a ranked path", async () => {
  for (const corrupt of [
    (e: NonNullable<Work["citationEvidence"]>) => { e.references[0].count = -1; },
    (e: NonNullable<Work["citationEvidence"]>) => { e.references[0].count = 1.5; },
    (e: NonNullable<Work["citationEvidence"]>) => { e.references[0].locators.pop(); },
    (e: NonNullable<Work["citationEvidence"]>) => { e.references.push(e.references[0]); },
    (e: NonNullable<Work["citationEvidence"]>) => { e.references[0].locators[1] = e.references[0].locators[0]; },
  ]) {
    const graph = makeGraph(); corrupt(graph.S.citationEvidence!);
    const result = await trace(provider(graph), graph.S);
    assert.equal(result.stoppedBecause, "partial-evidence");
    assert.deepEqual(result.edges, []);
  }
});

test("only resolved, dated, in-corpus references within the historical window are eligible", async () => {
  const graph = {
    S: work("S", 2017, { UNKNOWN: 1, OUTSIDE: 1, NEWER: 30, ANCIENT: 20, UNDATED: 1, VALID: 2, ZERO: 0 }),
    OUTSIDE: work("OUTSIDE", 1900, {}), NEWER: work("NEWER", 2020, {}), ANCIENT: work("ANCIENT", 1759, {}),
    UNDATED: work("UNDATED", 0, {}), VALID: work("VALID", 2017, {}), ZERO: work("ZERO", 1900, {}),
  };
  graph.OUTSIDE.paper.inSnapshot = false;
  const result = await trace(provider(graph), graph.S);
  assert.deepEqual(result.mainLine, ["S", "VALID"]);
  assert.deepEqual(result.edges.map(edge => edge.to), ["VALID"]);
  assert.equal(result.stoppedBecause, "no-references");
});

test("a stronger or tied unresolved identity blocks a weaker known continuation", async () => {
  for (const count of [2, 10]) {
    const seed = work("S", 2017, { UNKNOWN: count, KNOWN: 2 });
    const result = await trace(provider({ S: seed, KNOWN: work("KNOWN", 1900, {}) }), seed);
    assert.equal(result.stoppedBecause, "out-of-corpus");
    assert.deepEqual(result.mainLine, ["S"]);
    assert.deepEqual(result.edges, []);
  }
});

test("an exhausted eligible corpus is distinguished from a known empty bibliography", async () => {
  for (const counts of [{ UNKNOWN: 3 }, {}] as Record<string, number>[]) {
    const seed = work("S", 2017, counts);
    if (!Object.keys(counts).length) seed.citationEvidence!.excludedReferences = 1;
    assert.equal((await trace(provider({ S: seed }), seed)).stoppedBecause, "out-of-corpus");
  }
  const empty = work("S", 2017, {});
  assert.equal((await trace(provider({ S: empty }), empty)).stoppedBecause, "no-references");
});

test("same-year cycles stop at the strongest continuation rather than choosing a weaker root", async () => {
  const graph = { S: work("S", 2017, { A: 4 }), A: work("A", 2017, { S: 8, B: 2 }), B: work("B", 1760, {}) };
  const result = await trace(provider(graph), graph.S);
  assert.deepEqual(result.mainLine, ["S", "A"]);
  assert.equal(result.stoppedBecause, "cycle");
  assert.equal(result.stopPaperId, "A");
  assert.ok(!result.edges.some(edge => edge.from === "A"));
});

test("a strongest self citation reports a cycle and never emits a self edge", async () => {
  const seed = work("S", 2017, { S: 9, A: 1 });
  const result = await trace(provider({ S: seed, A: work("A", 1760, {}) }), seed);
  assert.equal(result.stoppedBecause, "cycle");
  assert.deepEqual(result.edges, []);
  assert.deepEqual(result.mainLine, ["S"]);
});

test("a weaker self citation is excluded without wasting the real continuation", async () => {
  const seed = work("S", 2017, { A: 9, S: 3, B: 2, C: 1 });
  const result = await trace(provider({ S: seed, A: work("A", 1760, {}), B: work("B", 1900, {}), C: work("C", 1800, {}) }), seed);
  assert.deepEqual(result.mainLine, ["S", "A"]);
  assert.deepEqual(result.edges.map(edge => edge.to), ["A", "B", "C"]);
  assert.equal(result.edges[0].weight, 9 / 12);
});

test("depth and node limits have honest stop positions and no dangling edges", async () => {
  const graph = makeGraph();
  const limitedDepth = await trace(provider(graph), graph.S, { ...DEFAULTS, maxDepth: 1 });
  assert.deepEqual(limitedDepth.mainLine, ["S", "B"]);
  assert.equal(limitedDepth.stoppedBecause, "max-depth");
  assert.equal(limitedDepth.stopPaperId, "B");
  for (const maxNodes of [1, 2, 3, 4, 5, 6]) {
    const result = await trace(provider(graph), graph.S, { ...DEFAULTS, maxNodes });
    assert.equal(result.stoppedBecause, "max-nodes");
    assert.ok(result.nodes.length <= maxNodes);
    assert.equal(result.mainLine.at(-1), result.stopPaperId);
    const ids = new Set(result.nodes.map(node => node.id));
    assert.ok(result.edges.every(edge => ids.has(edge.from) && ids.has(edge.to)));
    for (const from of new Set(result.edges.map(edge => edge.from))) {
      assert.ok(Math.abs(result.edges.filter(edge => edge.from === from).reduce((sum, edge) => sum + edge.weight, 0) - 1) < 1e-12);
    }
  }
});

test("the year floor is inclusive and takes precedence once reached", async () => {
  const seed = work("S", 1760);
  const result = await trace(provider({ S: seed }), seed, { ...DEFAULTS, maxDepth: 0 });
  assert.equal(result.stoppedBecause, "year-floor");
  assert.deepEqual(result.mainLine, ["S"]);
});

test("a main path can continue through a node already displayed as a side reference", async () => {
  const graph = { S: work("S", 2020, { A: 5, B: 3 }), A: work("A", 2019, { B: 4 }), B: work("B", 1760, {}) };
  const result = await trace(provider(graph), graph.S);
  assert.deepEqual(result.mainLine, ["S", "A", "B"]);
  assert.equal(result.nodes.length, 3);
  assert.equal(result.stoppedBecause, "year-floor");
});
