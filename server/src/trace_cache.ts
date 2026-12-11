import bundled from "../../data/demo-lineages.json" with { type: "json" };
import type { Lineage } from "../../shared/types.ts";
import { DEFAULTS, trace } from "./lineage.ts";
import { snapshotVersion, type Papers, type Store, type Work } from "./papers.ts";

const ttl = 7 * 86400;
const bundledLineages = bundled.lineages as Lineage[];
export const starterLineage = bundledLineages[0]!;
const warm = new Map(bundledLineages.map((lineage) => [lineage.seed, lineage]));
const inFlight = new WeakMap<Store, Map<string, Promise<Lineage>>>();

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
    const prepared = depth === DEFAULTS.maxDepth && bundled.snapshotVersion === snapshotVersion ? warm.get(id) : undefined;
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
