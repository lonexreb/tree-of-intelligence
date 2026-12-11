import test from "node:test";
import assert from "node:assert/strict";
import { trace } from "../src/lineage.ts";
import { findWarmMethodSeed, traceCached } from "../src/trace_cache.ts";
import { memoryStore, type Papers, type Work } from "../src/papers.ts";

// A tiny citation graph: S(2017) → A(2015), B(2016), C(2012), D(2020: newer than S, must be dropped)
// A → E(1998), F(1990); E → G(1950); G has no refs. B → A (second parent of A: extra edge only).
const P = (id: string, year: number, citedBy: number) => ({ id, title: id, year, citedBy, url: "", inSnapshot: false });
const graph: Record<string, Work> = {
  S: { paper: P("S", 2017, 9), refs: ["A", "B", "C", "D", "X"] }, // X is unknown to the source
  A: { paper: P("A", 2015, 300), refs: ["E", "F"] },
  B: { paper: P("B", 2016, 200), refs: ["A"] },
  C: { paper: P("C", 2012, 100), refs: [] },
  D: { paper: P("D", 2020, 999), refs: [] },
  E: { paper: P("E", 1998, 50), refs: ["G"] },
  F: { paper: P("F", 1990, 10), refs: [] },
  G: { paper: P("G", 1950, 5), refs: [] },
};
const fake = { works: async (ids: string[]) => new Map(ids.filter((i) => graph[i]).map((i) => [i, graph[i]])) } as unknown as Papers;

test("trace follows real refs, drops newer and unknown ones, keeps honest stop reason", async () => {
  const l = await trace(fake, graph.S);
  const ids = l.nodes.map((n) => n.id).sort();
  assert.deepEqual(ids, ["A", "B", "C", "E", "F", "G", "S"]);           // no D (newer), no X (unknown)
  assert.deepEqual(l.mainLine, ["S", "A", "E", "G"]);                    // heaviest edge each hop
  assert.ok(l.edges.some((e) => e.from === "B" && e.to === "A"));        // second parent kept as an edge
  assert.equal(l.nodes.filter((n) => n.id === "A").length, 1);           // deduped
  const sw = l.edges.filter((e) => e.from === "S").reduce((s, e) => s + e.weight, 0);
  assert.ok(Math.abs(sw - 1) < 1e-9);                                    // sibling weights sum to 1
  assert.equal(l.stoppedBecause, "no-references");
  assert.equal(l.oldestYear, 1950);
});

test("limits set the stop reason", async () => {
  assert.equal((await trace(fake, graph.S, { beam: 3, fullDepth: 2, maxDepth: 1, maxNodes: 60, yearFloor: 1760 })).stoppedBecause, "max-depth");
  const capped = await trace(fake, graph.S, { beam: 3, fullDepth: 2, maxDepth: 14, maxNodes: 3, yearFloor: 1760 });
  assert.equal(capped.stoppedBecause, "max-nodes");
  assert.deepEqual(capped.nodes.map(node => node.id), ["S", "A", "B"]);
  assert.deepEqual(capped.edges.map(edge => edge.to), ["A", "B"]);
  assert.equal((await trace(fake, graph.S, { beam: 3, fullDepth: 2, maxDepth: 14, maxNodes: 60, yearFloor: 1960 })).stoppedBecause, "year-floor");
});

test("a repeated trace uses the stored graph and different depths compute separately", async () => {
  const store = memoryStore();
  let reads = 0;
  const counted = { works: async (ids: string[]) => { reads += 1; return fake.works(ids); } } as Papers;
  const [first, concurrent] = await Promise.all([traceCached(store, counted, graph.S, 1), traceCached(store, counted, graph.S, 1)]);
  assert.equal(concurrent, first);
  const readsBefore = reads;
  assert.deepEqual(await traceCached(store, counted, graph.S, 1), first);
  assert.equal(reads, readsBefore);
  assert.ok((await traceCached(store, counted, graph.S, 2)).nodes.length > first.nodes.length);
  assert.ok(reads > readsBefore);
});

test("verified method inputs and related titles outrank globally popular background citations", async () => {
  const seedId = "W7225176081";
  const shortGpt = "W4412887764";
  const lens = "W7169817809";
  const refs = ["popular", "related", shortGpt, lens];
  const work = (id: string, title: string, citedBy: number): Work => ({
    paper: { ...P(id, 2025, citedBy), title }, refs: [],
  });
  const seed = { ...work(seedId, "Output-Aware Block Influence: Jacobian-Lens Weighting for Depth Pruning", 0), refs };
  const candidates = new Map([
    ["popular", work("popular", "Very Deep Convolutional Networks", 100000)],
    ["related", work("related", "Pruning Transformers by Depth", 30)],
    [shortGpt, work(shortGpt, "ShortGPT: Layers in Large Language Models are More Redundant Than You Expect", 644)],
    [lens, work(lens, "Verbalizable Representations Form a Global Workspace in Language Models", 251)],
  ]);
  const provider = { works: async () => candidates };
  const result = await trace(provider, seed);
  assert.deepEqual(result.edges.filter(edge => edge.from === seedId).map(edge => edge.to), [shortGpt, lens, "related"]);
  assert.equal(result.mainLine[1], shortGpt);
  const partial = await trace(provider, { ...seed, refs: ["popular", "related"] });
  assert.deepEqual(partial.edges.filter(edge => edge.from === seedId).map(edge => edge.to), ["related", "popular"]);
  assert.equal(partial.mainLine[1], "related");
});

test("the bundled J-BI lineage keeps verified method inputs during an upstream outage", async () => {
  const seed = findWarmMethodSeed("arXiv:2611.00015");
  assert.ok(seed);
  const unavailable = { works: async () => { throw new Error("Provider unavailable"); } } as unknown as Papers;
  for (const depth of [1, 14]) {
    const lineage = await traceCached(memoryStore(), unavailable, seed, depth);
    assert.deepEqual(lineage.edges.filter(edge => edge.from === seed.paper.id).slice(0, 2).map(edge => edge.to),
      ["W4412887764", "W7169817809"]);
  }
});
