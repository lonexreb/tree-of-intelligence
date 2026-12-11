// A citation spine supported by within-paper occurrence evidence, never global-count fallback.
import type { Lineage, LineageEdge, Paper, WorkId } from "../../shared/types.ts";
import type { Papers, Work } from "./papers.ts";

// fullDepth is retained for callers of the old beam traversal; the spine never expands side branches.
export interface TraceOpts { beam: number; fullDepth: number; maxDepth: number; maxNodes: number; yearFloor: number }
export const DEFAULTS: TraceOpts = { beam: 3, fullDepth: 0, maxDepth: 100, maxNodes: 301, yearFloor: 1760 };

/** Bibliographic context for lesson briefs; this is not occurrence-weighted lineage. */
export async function rankedRefs(papers: Papers, w: Work): Promise<Paper[]> {
  const found = await papers.works(w.refs);
  return w.refs.map((id) => found.get(id)?.paper).filter((p): p is Paper => !!p && p.year > 0 && p.year <= w.paper.year)
    .sort((a, b) => b.citedBy - a.citedBy || a.year - b.year);
}

export async function trace(papers: Papers, seed: Work, opts: TraceOpts = DEFAULTS): Promise<Lineage> {
  const nodes = new Map<WorkId, Paper>([[seed.paper.id, seed.paper]]);
  const edges: LineageEdge[] = [];
  const mainLine: WorkId[] = [seed.paper.id];
  const visited = new Set<WorkId>(mainLine);
  const evidenceSummary: NonNullable<Lineage["evidenceSummary"]> = [];
  let current = seed, depth = 0;
  let stopped: Lineage["stoppedBecause"] = "no-references";
  const width = Math.max(1, Math.min(3, Math.floor(opts.beam)));

  for (;;) {
    if (current.paper.year <= opts.yearFloor) { stopped = "year-floor"; break; }
    if (depth >= opts.maxDepth) { stopped = "max-depth"; break; }
    const evidence = current.citationEvidence;
    if (!evidence) { stopped = "missing-evidence"; break; }
    evidenceSummary.push({ paperId: current.paper.id, matchedReferences: evidence.references.length,
      excludedReferences: evidence.excludedReferences, excludedMaxCount: evidence.excludedMaxCount,
      sourceUrl: evidence.sourceUrl, sourceVersion: evidence.sourceVersion });
    if (evidence.coverage !== "complete") { stopped = "partial-evidence"; break; }

    // Corrupt or ambiguous extraction cannot establish a strongest reference.
    // Zero mentions are valid bibliography entries but cannot create a trace edge.
    const ids = new Set<string>();
    const invalid = evidence.references.some(ref => {
      if (!ref.id || ids.has(ref.id) || !Number.isSafeInteger(ref.count) || ref.count < 0 ||
          ref.locators.length !== ref.count || new Set(ref.locators).size !== ref.locators.length ||
          ref.locators.some(locator => !locator)) return true;
      ids.add(ref.id);
      return false;
    });
    if (invalid) { stopped = "partial-evidence"; break; }
    const counted = evidence.references.filter(ref => ref.count > 0);
    const found = await papers.works(counted.map(ref => ref.id));
    const eligible = counted.flatMap(ref => {
      const work = found.get(ref.id), paper = work?.paper;
      return work && paper && paper.inSnapshot && Number.isInteger(paper.year) &&
        paper.year >= opts.yearFloor && paper.year <= current.paper.year ? [{ ref, work }] : [];
    }).sort((a, b) => b.ref.count - a.ref.count || a.work.paper.year - b.work.paper.year ||
      (a.ref.id < b.ref.id ? -1 : a.ref.id > b.ref.id ? 1 : 0));
    if (!eligible.length) {
      stopped = counted.length || evidence.excludedReferences > 0 ? "out-of-corpus" : "no-references";
      break;
    }
    // A missing corpus identity must not make a weaker known reference appear
    // to be the strongest continuation. Ties also need resolved metadata.
    const unresolvedMax = Math.max(0, ...counted.filter(ref => {
      const paper = found.get(ref.id)?.paper;
      return !paper || !paper.inSnapshot || !Number.isInteger(paper.year) || paper.year <= 0;
    }).map(ref => ref.count));
    if (Math.max(evidence.excludedMaxCount ?? 0, unresolvedMax) >= eligible[0].ref.count) { stopped = "out-of-corpus"; break; }
    // Do not choose a weaker alternative to escape a cycle or display self-links.
    if (visited.has(eligible[0].ref.id)) { stopped = "cycle"; break; }
    // A weaker self-citation must not consume one of the three visible references.
    const picks = eligible.filter(pick => pick.ref.id !== current.paper.id).slice(0, width);

    const admitted: typeof picks = [];
    let limited = false;
    for (const pick of picks) {
      if (!nodes.has(pick.ref.id)) {
        if (nodes.size >= opts.maxNodes) { limited = true; break; }
        nodes.set(pick.ref.id, pick.work.paper);
      }
      admitted.push(pick);
    }
    if (!admitted.length) { stopped = "max-nodes"; break; }
    const total = admitted.reduce((sum, pick) => sum + pick.ref.count, 0);
    for (const { ref } of admitted) {
      edges.push({
        from: current.paper.id, to: ref.id, weight: ref.count / total, occurrences: ref.count,
        evidence: { sourceUrl: evidence.sourceUrl, sourceVersion: evidence.sourceVersion, locators: [...ref.locators] },
        ...(eligible.filter(other => other.ref.count === ref.count).length > 1 ? { tied: true } : {}),
      });
    }
    current = admitted[0].work;
    mainLine.push(current.paper.id); visited.add(current.paper.id); depth++;
    if (limited) { stopped = "max-nodes"; break; }
  }

  const all = [...nodes.values()];
  return {
    seed: seed.paper.id, nodes: all, edges, mainLine,
    oldestYear: Math.min(...all.map(paper => paper.year)),
    rankingBasis: "in-paper-occurrences", rankingScope: "matched-current-corpus", evidenceSummary,
    yearFloor: opts.yearFloor, stopPaperId: current.paper.id,
    stoppedBecause: stopped, generatedAt: new Date().toISOString(),
  };
}
