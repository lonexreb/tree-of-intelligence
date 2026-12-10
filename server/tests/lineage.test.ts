import test from "node:test";
import assert from "node:assert/strict";
import { trace } from "../src/lineage.ts";
import type { Papers, Work } from "../src/papers.ts";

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
  assert.equal((await trace(fake, graph.S, { beam: 3, fullDepth: 2, maxDepth: 14, maxNodes: 3, yearFloor: 1760 })).stoppedBecause, "max-nodes");
  assert.equal((await trace(fake, graph.S, { beam: 3, fullDepth: 2, maxDepth: 14, maxNodes: 60, yearFloor: 1960 })).stoppedBecause, "year-floor");
});
