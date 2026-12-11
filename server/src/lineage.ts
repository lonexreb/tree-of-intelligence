// Root lineage (docs/product-reference.md §6). Only edges OpenAlex actually reports; never invented.
import type { Lineage, LineageEdge, Paper, WorkId } from "../../shared/types.ts";
import type { Papers, Work } from "./papers.ts";

export interface TraceOpts { beam: number; fullDepth: number; maxDepth: number; maxNodes: number; yearFloor: number }
export const DEFAULTS: TraceOpts = { beam: 3, fullDepth: 2, maxDepth: 14, maxNodes: 60, yearFloor: 1760 };

/** Best references of one work: known to OpenAlex, not newer than the child, most-cited then oldest. */
export async function rankedRefs(papers: Papers, w: Work): Promise<Paper[]> {
  const found = await papers.works(w.refs);
  return [...new Set(w.refs)].map((id) => found.get(id)?.paper).filter((p): p is Paper => !!p && p.year > 0 && p.year <= w.paper.year)
    .sort((a, b) => b.citedBy - a.citedBy || a.year - b.year);
}

export async function trace(papers: Papers, seed: Work, opts: TraceOpts = DEFAULTS): Promise<Lineage> {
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
      const ranked = (await rankedRefs(papers, w)).filter((p) => p.id !== id).slice(0, width);
      let available = opts.maxNodes - nodes.size;
      const picks = ranked.filter((p) => nodes.has(p.id) || available-- > 0);
      const total = picks.reduce((s, p) => s + p.citedBy, 0) || 1;
      for (const p of picks) {
        edges.push({ from: id, to: p.id, weight: picks.length === 1 ? 1 : p.citedBy / total });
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
