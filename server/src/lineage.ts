// Root lineage (docs/product-reference.md §6). Only edges OpenAlex actually reports; never invented.
import type { Lineage, LineageEdge, Paper, WorkId } from "../../shared/types.ts";
import type { Papers, Work } from "./papers.ts";
import { methodReferences } from "./method_references.ts";

export interface TraceOpts { beam: number; fullDepth: number; maxDepth: number; maxNodes: number; yearFloor: number }
export const DEFAULTS: TraceOpts = { beam: 3, fullDepth: 2, maxDepth: 14, maxNodes: 60, yearFloor: 1760 };

const common = new Set(["large", "language", "model", "network", "neural", "learning", "using", "based", "approach", "method", "efficient", "data", "deep", "study", "state", "art", "new", "toward", "through", "from", "with", "this", "that", "more", "than", "over"]);
const terms = (title: string) => new Set((title.toLowerCase().match(/[a-z0-9]+/g) ?? [])
  .map(word => word.length > 4 ? word.replace(/(?:ing|s)$/, "") : word)
  .filter(word => word.length >= 3 && !common.has(word)));

function relevance(title: string, parent: Set<string>, seed: Set<string>): number {
  let score = 0;
  for (const term of terms(title)) {
    if (parent.has(term)) score += 2;
    if (seed.has(term)) score += 1;
  }
  return score;
}

async function rank(papers: Pick<Papers, "works">, w: Work, seedTitle: string) {
  const found = await papers.works(w.refs);
  const methods = new Map((methodReferences[w.paper.id] ?? []).map(({ id }, index) => [id, index]));
  const parentTerms = terms(w.paper.title);
  const seedTerms = w.paper.title === seedTitle ? parentTerms : terms(seedTitle);
  return [...new Set(w.refs)].map((id) => found.get(id)?.paper).filter((p): p is Paper => !!p && p.year > 0 && p.year <= w.paper.year)
    .map(paper => ({ paper, method: methods.get(paper.id) ?? Infinity, relevance: relevance(paper.title, parentTerms, seedTerms) }))
    .sort((a, b) => (a.method === b.method ? 0 : a.method - b.method) || b.relevance - a.relevance
      || b.paper.citedBy - a.paper.citedBy || a.paper.year - b.paper.year || a.paper.id.localeCompare(b.paper.id));
}

export async function rankedRefs(papers: Pick<Papers, "works">, work: Work): Promise<Paper[]> {
  return (await rank(papers, work, work.paper.title)).map(({ paper }) => paper);
}

export async function trace(papers: Pick<Papers, "works">, seed: Work, opts: TraceOpts = DEFAULTS): Promise<Lineage> {
  const nodes = new Map<WorkId, Paper>([[seed.paper.id, seed.paper]]);
  const edges: LineageEdge[] = [];
  const works = new Map<WorkId, Work>([[seed.paper.id, seed]]);
  let frontier: WorkId[] = [seed.paper.id];
  let depth = 0, stopped: Lineage["stoppedBecause"] = "no-references";

  search: while (frontier.length) {
    if (depth >= opts.maxDepth) { stopped = "max-depth"; break; }
    const width = depth < opts.fullDepth ? opts.beam : 1;
    const next: WorkId[] = [];
    // Make sure every frontier work has its reference list loaded.
    const need = frontier.filter((id) => !works.has(id));
    for (const [id, w] of await papers.works(need)) works.set(id, w);
    for (const id of frontier) {
      const w = works.get(id);
      if (!w) continue;
      if (w.paper.year < opts.yearFloor) { stopped = "year-floor"; continue; }
      const ranked = (await rank(papers, w, seed.paper.title)).filter(({ paper }) => paper.id !== id).slice(0, width);
      let available = opts.maxNodes - nodes.size;
      const picks = ranked.filter(({ paper }) => nodes.has(paper.id) || available-- > 0);
      const useMethodRank = picks.some(item => Number.isFinite(item.method) || item.relevance > 0);
      const weights = picks.map(({ paper }, index) => useMethodRank ? picks.length - index : paper.citedBy);
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      for (const [index, { paper: p }] of picks.entries()) {
        edges.push({ from: id, to: p.id, weight: total ? weights[index]! / total : 1 / picks.length });
        if (nodes.has(p.id)) continue; // later parents become extra edges only
        nodes.set(p.id, p);
        next.push(p.id);
      }
      if (picks.length < ranked.length) { stopped = "max-nodes"; break search; }
    }
    frontier = next;
    depth++;
  }

  // Main line: from the seed, follow the heaviest edge each hop (no cycles).
  const mainLine: WorkId[] = [seed.paper.id];
  for (let cur = seed.paper.id; ;) {
    const best = edges.filter((e) => e.from === cur && !mainLine.includes(e.to)).sort((a, b) => b.weight - a.weight)[0];
    if (!best) break;
    mainLine.push(cur = best.to);
  }
  const all = [...nodes.values()];
  return {
    seed: seed.paper.id, nodes: all, edges, mainLine,
    oldestYear: Math.min(...all.map((p) => p.year)),
    stoppedBecause: stopped, generatedAt: new Date().toISOString(),
  };
}
