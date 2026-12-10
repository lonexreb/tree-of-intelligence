import { writeFile } from "node:fs/promises";
import type { Lineage } from "../../shared/types.ts";
import { trace } from "../src/lineage.ts";
import { memoryStore, Papers, snapshotVersion } from "../src/papers.ts";

const demoPapers = ["Attention Is All You Need", "Deep Residual Learning for Image Recognition", "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding"];
const papers = new Papers(memoryStore(), process.env.OPENALEX_API_KEY);
const lineages: Lineage[] = [];
for (const title of demoPapers) {
  const seed = await papers.resolve(title);
  if (seed?.paper.title !== title) throw new Error(`Could not resolve the demo paper “${title}”`);
  const lineage = await trace(papers, seed);
  if (!lineage.edges.length) throw new Error(`No references available for “${title}”`);
  lineages.push(lineage);
  console.log(`${title} · ${lineage.nodes.length} papers · ${lineage.edges.length} references`);
}

await writeFile(new URL("../../data/demo-lineages.json", import.meta.url), JSON.stringify({
  snapshotVersion, lineages,
}) + "\n");
