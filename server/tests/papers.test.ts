import test from "node:test";
import assert from "node:assert/strict";
import { Papers, memoryStore } from "../src/papers.ts";

test("an exact bundled Adam title opens without an external search",async()=>{
  let calls=0;
  const papers=new Papers(memoryStore(),undefined,async()=>{calls++;throw new Error("Offline");});
  const found=await papers.search("Adam: A Method for Stochastic Optimization",10);
  assert.equal(found[0].id,"W2964121744");
  assert.equal(found[0].inSnapshot,true);
  assert.equal(calls,0);
});
test("failed external supplementation preserves real bundled matches",async()=>{
  let calls=0;
  const papers=new Papers(memoryStore(),undefined,async()=>{calls++;throw new Error("Provider unavailable");});
  const local=papers.searchSnapshot("Adam",100);
  assert.ok(local.length>0 && local.length<100);
  assert.deepEqual(await papers.search("Adam",100),local);
  assert.equal(calls,1);
});
test("an unavailable provider with no bundled matches remains an error",async()=>{
  const papers=new Papers(memoryStore(),undefined,async()=>{throw new Error("Provider unavailable");});
  await assert.rejects(()=>papers.search("definitely_no_matching_paper_947392",10),/Provider unavailable/);
});
