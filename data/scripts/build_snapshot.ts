// OpenAlex → data/snapshot.json: the most-cited AI works, compact form (AGENTS.md §13).
// Run: OPENALEX_API_KEY=… node data/scripts/build_snapshot.ts [--limit 500]
// Node ≥ 23 runs .ts directly. No dependencies.
import { writeFileSync } from "node:fs";
import type { Branch } from "../../shared/types.ts";

const API = "https://api.openalex.org";
const KEY = process.env.OPENALEX_API_KEY;
const LIMIT = Number(process.argv[process.argv.indexOf("--limit") + 1]) || 5000;
const OUT = new URL("../snapshot.json", import.meta.url);
if (!KEY && LIMIT > 200) { console.error("OPENALEX_API_KEY is required past 200 works (cursor paging). Get one at https://openalex.org/settings/api"); process.exit(1); }
const SEEDS = ["1706.03762", "1707.06347", "2203.02155", "1512.03385", "2006.11239"]; // AGENTS.md §11

let calls = 0, spentUsd = 0, last: Headers | undefined;
async function get(path: string, params: Record<string, string | number>): Promise<any> {
  const u = new URL(API + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  if (KEY) u.searchParams.set("api_key", KEY);
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(u);
    calls++; spentUsd += Number(r.headers.get("x-ratelimit-cost-usd") ?? 0); last = r.headers;
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && attempt < 4) { await new Promise((ok) => setTimeout(ok, 2000 * 2 ** attempt)); continue; }
    throw new Error(`${r.status} ${path}: ${(await r.text()).slice(0, 200)}`);
  }
}
const short = (id: string) => id.replace("https://openalex.org/", "");

// 1. Subfield ids, found at runtime.
async function subfield(q: string) {
  const r = (await get("/subfields", { search: q, select: "id,display_name" })).results;
  console.log(`subfields "${q}":`, r.map((s: any) => `${short(s.id)} ${s.display_name}`).join(" · "));
  return r;
}
const ai = (await subfield("artificial intelligence"))[0];
const cv = (await subfield("computer vision"))[0];
await subfield("linguistics"); // ponytail: printed only; these are general linguistics, NLP papers already sit under AI.
const subfieldIds = [ai, cv].map((s) => short(s.id).replace("subfields/", "")).join("|");

// 2. Most-cited works, cursor paging.
const SELECT = "id,display_name,publication_year,cited_by_count,doi,referenced_works,primary_topic";
const works = new Map<string, any>();
let cursor = "*";
while (works.size < LIMIT && cursor) {
  const page = await get("/works", {
    filter: `primary_topic.subfield.id:${subfieldIds}`, sort: "cited_by_count:desc",
    per_page: 200, cursor, select: SELECT,
  });
  for (const w of page.results) if (works.size < LIMIT) works.set(short(w.id), w);
  cursor = page.meta.next_cursor;
  process.stdout.write(`\rworks: ${works.size}`);
}
console.log();

// 3. Force-include the demo seeds by arXiv DOI.
const seedRes = (await get("/works", { filter: `doi:${SEEDS.map((a) => `10.48550/arxiv.${a}`).join("|")}`, select: SELECT, per_page: 10 })).results;
for (const w of seedRes) works.set(short(w.id), w);
// OpenAlex often holds a conference and an arXiv record of one paper: keep the most-cited, carry the arXiv DOI over.
const norm = (t = "") => t.toLowerCase().replace(/[^a-z0-9]/g, "");
const keep = new Map<string, any>();
for (const [id, w] of [...works].sort((a, b) => b[1].cited_by_count - a[1].cited_by_count)) {
  const k = keep.get(norm(w.display_name));
  if (!k) { keep.set(norm(w.display_name), w); continue; }
  if (!/10\.48550\/arxiv/i.test(k.doi ?? "") && /10\.48550\/arxiv/i.test(w.doi ?? "")) k.doi = w.doi;
  works.delete(id);
}
const missing = SEEDS.filter((a) => !seedRes.some((w: any) => w.doi?.toLowerCase().endsWith(a)));
if (missing.length) console.warn("seeds not found by arXiv DOI:", missing.join(", "));

// 4. top3RefIds: each work's 3 most-cited references. Counts for refs outside the snapshot are batch-resolved.
const cites = new Map<string, number>([...works].map(([id, w]) => [id, w.cited_by_count]));
const unknown = [...new Set([...works.values()].flatMap((w) => w.referenced_works.map(short)))].filter((id) => !cites.has(id));
for (let i = 0; i < unknown.length; i += 100) {
  const batch = unknown.slice(i, i + 100);
  const r = await get("/works", { filter: `openalex:${batch.join("|")}`, select: "id,cited_by_count", per_page: 100 });
  for (const w of r.results) cites.set(short(w.id), w.cited_by_count);
  process.stdout.write(`\rrefs resolved: ${Math.min(i + 100, unknown.length)}/${unknown.length}`);
}
console.log();

// 5. Branch by keyword rules (first match wins), then subfield.
const RULES: [Branch, RegExp][] = [
  ["post-training-alignment", /human feedback|instruction|alignment|preference|rlhf|harmless/i],
  ["reasoning", /reasoning|chain[- ]of[- ]thought|theorem|math word/i],
  ["rl", /reinforcement|policy|q-learning|reward|actor-critic|game of go|atari|markov decision/i],
  ["serving-inference", /quantiz|pruning|distill|inference|efficient|compression|mobilenet/i],
  ["attention-transformers", /transformer|attention|bert|self-attention/i],
  ["pretraining", /pre-?train|language models?|few-shot|scaling law|gpt|llama|herd of models|foundation model/i],
  ["optimization", /optimi[sz]|gradient descent|adam|stochastic|dropout|batch normali[sz]|regulari[sz]/i],
  ["probability", /bayes|probabilis|variational|statistic|clustering|classification and|dirichlet|filtering|gaussian process|markov|inference in|monte carlo/i],
  ["linear-algebra", /matrix|eigen|singular value|tensor decomposition|low-rank|principal component/i],
  ["nlp-pre-transformer", /recurrent|short-term memory|sequence|word|translation|embedding|sentiment|parsing|language|text|speech/i],
  ["vision", /image|visual|vision|convolution|object detection|segmentation|video|face/i],
  ["foundations", /neural network|deep learning|backprop|perceptron|learning representations|support.vector|bagging|boosting|random forest/i],
];
function branchOf(title: string, topic = "", subfield = ""): Branch {
  const s = `${title} ${topic}`;
  for (const [b, re] of RULES) if (re.test(s)) return b === "nlp-pre-transformer" && /transformer|bert|gpt/i.test(s) ? "attention-transformers" : b;
  return /Computer Vision/.test(subfield) ? "vision" : "other";
}

// 6. Compact rows, most-cited first.
const rows = [...works.entries()].map(([id, w]) => ({
  id, title: w.display_name, year: w.publication_year, citedBy: w.cited_by_count,
  ...(w.doi?.toLowerCase().includes("10.48550/arxiv.") ? { arxivId: w.doi.split(/arxiv\./i)[1] } : {}),
  branch: branchOf(w.display_name ?? "", w.primary_topic?.display_name, w.primary_topic?.subfield?.display_name),
  top3RefIds: w.referenced_works.map(short).filter((r: string) => cites.has(r))
    .sort((a: string, b: string) => cites.get(b)! - cites.get(a)!).slice(0, 3),
})).sort((a, b) => b.citedBy - a.citedBy);

const json = JSON.stringify({ generatedAt: new Date().toISOString(), subfields: subfieldIds, works: rows });
writeFileSync(OUT, json);
const byBranch = Object.entries(rows.reduce((m: any, r) => ((m[r.branch] = (m[r.branch] ?? 0) + 1), m), {})).map(([b, n]) => `${b}:${n}`).join(" ");
console.log(`wrote ${rows.length} works, ${(json.length / 1024).toFixed(0)} KB → data/snapshot.json`);
console.log(`branches: ${byBranch}`);
console.log(`budget: ${calls} calls, $${spentUsd.toFixed(4)} spent, $${last?.get("x-ratelimit-remaining-usd")} remaining of $${last?.get("x-ratelimit-limit-usd")}/day${KEY ? "" : " (no key: shared IP budget)"}`);
