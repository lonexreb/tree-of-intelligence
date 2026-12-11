import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import evidence from "../../data/citation-pilot/evidence.json" with { type: "json" };
import { Papers, memoryStore } from "../src/papers.ts";
import { trace } from "../src/lineage.ts";

test("bundled evidence matches corpus revision and retains extraction coverage", () => {
  const raw = readFileSync(new URL("../../data/snapshot.json", import.meta.url));
  assert.equal(evidence.corpusSha256,createHash("sha256").update(raw).digest("hex"));
  assert.equal(evidence.corpusWorks,4876);
  assert.equal(evidence.rankingScope,"matched-current-corpus");
  for (const source of Object.values(evidence.works)) {
    assert.equal(source.coverage,"complete");
    assert.match(source.sourceUrl,/^https:\/\/arxiv.org\/html\/\d{4}\.\d{4,5}v\d+$/);
    for (const reference of source.references) {
      assert.equal(reference.count,reference.locators.length);
      assert.equal(new Set(reference.locators).size,reference.count);
    }
  }
});

test("Transformer uses its eight-eight-five occurrence ranking and stops at stronger unmatched GNMT references", async () => {
  const papers = new Papers(memoryStore(),undefined,async()=>{throw new Error("Unexpected network");});
  const seed = (await papers.resolve("W2626778328"))!;
  const result = await trace(papers,seed);
  assert.deepEqual(result.mainLine,["W2626778328","W2525778437"]);
  assert.deepEqual(result.edges.map(edge=>[edge.to,edge.occurrences]),[
    ["W2525778437",8],["W2613904329",8],["W2133564696",5],
  ]);
  assert.ok(result.edges[0].tied);
  assert.equal(result.stoppedBecause,"out-of-corpus");
  assert.equal(result.evidenceSummary?.[1].excludedMaxCount,12);
  assert.ok(!result.edges.some(edge=>edge.from === "W2525778437"),"do not choose a weaker known reference when a stronger target is unresolved");
});

test("a bundled paper without full text has an honest seed-only result",async()=>{
  const papers = new Papers(memoryStore(),undefined,async()=>{throw new Error("Unexpected network");});
  const result = await trace(papers,(await papers.resolve("W2964121744"))!);
  assert.equal(result.stoppedBecause,"missing-evidence");
  assert.equal(result.edges.length,0);
  assert.deepEqual(result.mainLine,["W2964121744"]);
});

test("bundled arXiv identifiers retain pilot evidence without provider access", async()=>{
  const papers = new Papers(memoryStore(),undefined,async()=>{throw new Error("Unexpected network");});
  for (const query of ["1706.03762", "arxiv:1706.03762", "https://arxiv.org/abs/1706.03762v7"]) {
    const work = await papers.resolve(query);
    assert.equal(work?.paper.id,"W2626778328");
    assert.equal(work?.citationEvidence?.sourceVersion,"1706.03762v7");
  }
});
