import bundled from "../../data/demo-lineages.json" with { type: "json" };
import methodBundled from "../../data/method-lineages.json" with { type: "json" };
import type { Lineage } from "../../shared/types.ts";
import { DEFAULTS, trace } from "./lineage.ts";
import { snapshotVersion, type Papers, type Store, type Work } from "./papers.ts";

const ttl = 7 * 86400;
const bundledLineages = bundled.lineages as Lineage[];
export const starterLineage = bundledLineages[0]!;
const warm = new Map(bundledLineages.map((lineage) => [lineage.seed, lineage]));
const methodWarm = new Map(methodBundled.snapshotVersion === snapshotVersion
  ? (methodBundled.lineages as Lineage[]).map(lineage => [lineage.seed, lineage])
  : []);
const inFlight = new WeakMap<Store, Map<string, Promise<Lineage>>>();

export function findWarmMethodSeed(input: string): Work | undefined {
  const query = input.trim().toLowerCase();
  const id = query.match(/^(?:(?:arxiv:|https:\/\/arxiv\.org\/(?:abs|pdf)\/))?(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?$/)?.[1];
  for (const lineage of methodWarm.values()) {
    const paper = lineage.nodes.find(node => node.id === lineage.seed);
    if (paper && (paper.id.toLowerCase() === query || paper.title.toLowerCase() === query || paper.arxivId === id && id !== undefined)) {
      return { paper, refs: lineage.edges.filter(edge => edge.from === paper.id).map(edge => edge.to) };
    }
  }
}

/** Only cache the citation graph; caller-specific learner levels are loaded per request. */
export async function traceCached(store: Store, papers: Papers, seed: Work, depth = DEFAULTS.maxDepth): Promise<Lineage> {
  const id = seed.paper.id;
  const key = `lineage:method-v1:${snapshotVersion}:${id}:${depth}`;
  let pending = inFlight.get(store);
  if (!pending) inFlight.set(store, pending = new Map());
  const running = pending.get(key);
  if (running) return running;

  const compute = async () => {
    const stored = await store.get(key);
    if (stored) {
      try { return JSON.parse(stored) as Lineage; }
      catch { /* An interrupted or malformed cache entry can be regenerated. */ }
    }
    const prepared = methodWarm.get(id) ?? (depth === DEFAULTS.maxDepth && bundled.snapshotVersion === snapshotVersion ? warm.get(id) : undefined);
    if (prepared) {
      const candidates = new Map(prepared.nodes.map(paper => [paper.id, { paper, refs: [] as string[] }]));
      for (const edge of prepared.edges) candidates.get(edge.from)?.refs.push(edge.to);
      const bundledPapers = {
        works: async (ids: string[]) => new Map(ids.flatMap(workId => {
          const work = candidates.get(workId);
          return work ? [[workId, work] as const] : [];
        })),
      };
      return trace(bundledPapers, candidates.get(id) ?? seed, { ...DEFAULTS, maxDepth: depth });
    }
    const lineage = await trace(papers, seed, { ...DEFAULTS, maxDepth: depth });
    await store.put(key, JSON.stringify(lineage), { expirationTtl: ttl });
    return lineage;
  };
  const result = compute();
  pending.set(key, result);
  try { return await result; }
  finally { pending.delete(key); }
}
