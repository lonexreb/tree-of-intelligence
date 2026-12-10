// New papers per branch from the arXiv API (free, no key). arXiv asks for ≤1 request / 3 s: results are cached for an hour.
// ponytail: arXiv only. alphaXiv's MCP (api.alphaxiv.org/mcp/v1, get_hot_feed / discover_papers) can rank by popularity once an alphaXiv key exists.
import type { Branch, NewPaperEvent } from "../../shared/types.ts";
import type { Store } from "./papers.ts";

// Branch → arXiv search_query and the phrase used for "why".
const QUERY: Partial<Record<Branch, [string, string]>> = {
  "rl": ['cat:cs.LG AND abs:"reinforcement learning"', "reinforcement learning"],
  "post-training-alignment": ['(cat:cs.CL OR cat:cs.LG) AND (abs:RLHF OR abs:"preference optimization" OR abs:"alignment")', "post-training and alignment"],
  "reasoning": ['(cat:cs.CL OR cat:cs.AI) AND abs:reasoning', "reasoning"],
  "attention-transformers": ['cat:cs.LG AND abs:transformer AND abs:attention', "attention and Transformers"],
  "pretraining": ['cat:cs.CL AND abs:"language model" AND abs:pretraining', "pretraining"],
  "midtraining": ['cat:cs.CL AND (abs:"mid-training" OR abs:midtraining OR abs:"continued pretraining")', "mid-training"],
  "serving-inference": ['(cat:cs.LG OR cat:cs.DC) AND abs:inference AND (abs:quantization OR abs:serving OR abs:"speculative decoding")', "serving and inference"],
  "vision": ["cat:cs.CV", "computer vision"],
  "optimization": ['cat:cs.LG AND (abs:optimizer OR abs:"gradient descent")', "optimization"],
  "probability": ['(cat:stat.ML) AND (abs:bayesian OR abs:variational)', "probabilistic ML"],
  "linear-algebra": ['cat:cs.LG AND (abs:"low-rank" OR abs:matrix)', "linear algebra for ML"],
  "nlp-pre-transformer": ['cat:cs.CL AND (abs:embedding OR abs:"machine translation")', "classic NLP"],
  "foundations": ['cat:cs.LG AND abs:"deep learning" AND abs:theory', "deep-learning foundations"],
};
export const DEFAULT_BRANCHES: Branch[] = ["rl", "post-training-alignment", "reasoning"];

const tag = (xml: string, t: string) => xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1]?.replace(/\s+/g, " ").trim() ?? "";
const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

export async function whatsNew(store: Store, branches: Branch[], days: number, limit = 5, fetcher: typeof fetch = (...a) => fetch(...a)): Promise<NewPaperEvent[]> {
  const since = Date.now() - days * 86400_000;
  const out: NewPaperEvent[] = [];
  const seen = new Set<string>();
  const per = Math.max(1, Math.ceil(limit / branches.length));
  for (const branch of branches) {
    const q = QUERY[branch];
    if (!q) continue;
    const key = `arxiv:${branch}`;
    let xml = await store.get(key);
    if (!xml) {
      const u = new URL("https://export.arxiv.org/api/query");
      u.search = new URLSearchParams({ search_query: q[0], sortBy: "submittedDate", sortOrder: "descending", max_results: "25" }).toString();
      const r = await fetcher(u, { headers: { "User-Agent": "banyan-tree (research learning plugin)" } });
      if (!r.ok) throw new Error(`arXiv ${r.status}`);
      xml = await r.text();
      await store.put(key, xml, { expirationTtl: 3600 });
    }
    let taken = 0;
    for (const entry of xml.split("<entry>").slice(1)) {
      if (taken >= per) break;
      const id = tag(entry, "id").match(/abs\/([^v\s]+)/)?.[1];
      const published = Date.parse(tag(entry, "published"));
      if (!id || seen.has(id) || !(published >= since)) continue;
      seen.add(id);
      taken++;
      out.push({ arxivId: id, title: unescape(tag(entry, "title")), branch, url: `https://arxiv.org/abs/${id}`, why: `New on your ${q[1]} branch (${new Date(published).toISOString().slice(0, 10)}).` });
    }
  }
  return out.slice(0, limit);
}
