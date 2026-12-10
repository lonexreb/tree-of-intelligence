import test from "node:test";
import assert from "node:assert/strict";
import { whatsNew } from "../src/arxiv.ts";
import { memoryStore } from "../src/papers.ts";

const entry = (id: string, title: string, published: string) =>
  `<entry><id>http://arxiv.org/abs/${id}v2</id><published>${published}</published><title>${title}</title></entry>`;
const today = new Date().toISOString();
const old = new Date(Date.now() - 30 * 86400_000).toISOString();

test("parses entries, keeps only recent ones, caches per branch, unescapes titles", async () => {
  let calls = 0;
  const xml = `<feed>${entry("2612.00001", "PPO &amp; friends", today)}${entry("2612.00002", "Old one", old)}</feed>`;
  const fetcher = (async () => { calls++; return new Response(xml); }) as typeof fetch;
  const store = memoryStore();
  const a = await whatsNew(store, ["rl"], 7, 5, fetcher);
  assert.deepEqual(a.map((p) => [p.arxivId, p.title]), [["2612.00001", "PPO & friends"]]);
  assert.match(a[0].why, /reinforcement learning branch/);
  await whatsNew(store, ["rl"], 7, 5, fetcher);
  assert.equal(calls, 1); // second call served from cache
});
