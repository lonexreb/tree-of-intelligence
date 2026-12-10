// Paper lookup: bundled snapshot first, then OpenAlex. Never fabricates a paper: unknown ids stay unknown.
import type { Branch, Paper, WorkId } from "../../shared/types.ts";
import snapshotJson from "../../data/snapshot.json" with { type: "json" };

/** Key/value storage: Cloudflare KV in the Worker, a Map in local Node. */
export interface Store {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
}
export const memoryStore = (): Store => {
  const m = new Map<string, string>();
  return { get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } };
};

type Row = { id: string; title: string; year: number; citedBy: number; arxivId?: string; branch: Branch; top3RefIds: string[] };
export const snapshotVersion = snapshotJson.generatedAt;
const rows = (snapshotJson as { works: Row[] }).works;
const byId = new Map(rows.map((r) => [r.id, r]));
const byArxivId = new Map(rows.flatMap((row) => row.arxivId ? [[row.arxivId, row] as const] : []));
export const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const byTitle = new Map(rows.map((r) => [norm(r.title), r]));

const urlFor = (id: string, arxivId?: string, doi?: string) =>
  arxivId ? `https://arxiv.org/abs/${arxivId}` : doi ? (doi.startsWith("http") ? doi : `https://doi.org/${doi}`) : `https://openalex.org/${id}`;
const fromRow = (r: Row): Paper => ({ id: r.id, title: r.title, year: r.year, citedBy: r.citedBy, url: urlFor(r.id, r.arxivId), branch: r.branch, inSnapshot: true, ...(r.arxivId ? { arxivId: r.arxivId } : {}) });

/** A work plus its references, ranked best-first where the source already ranked them. */
export interface Work { paper: Paper; refs: WorkId[] }

const API = "https://api.openalex.org";
const SELECT = "id,display_name,publication_year,cited_by_count,doi,referenced_works";
const short = (id: string) => id.replace("https://openalex.org/", "");
const arxivOf = (doi?: string | null) => doi?.toLowerCase().match(/10\.48550\/arxiv\.(.+)$/)?.[1];

export class Papers {
  private store: Store; private apiKey?: string; private fetcher: typeof fetch;
  constructor(store: Store, apiKey?: string, fetcher: typeof fetch = (...a) => fetch(...a)) { // bound call: Workers reject an unbound fetch
    this.store = store; this.apiKey = apiKey; this.fetcher = fetcher;
  }

  private async api(path: string, params: Record<string, string | number>): Promise<any> {
    const u = new URL(API + path);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
    if (this.apiKey) u.searchParams.set("api_key", this.apiKey);
    for (let attempt = 0; ; attempt++) {
      const r = await this.fetcher(u);
      if (r.ok) return r.json();
      if ((r.status === 429 || r.status >= 500) && attempt < 3) { await new Promise((ok) => setTimeout(ok, 500 * 2 ** attempt)); continue; }
      throw new Error(`OpenAlex ${r.status}`);
    }
  }

  private toWork(w: any): Work {
    const id = short(w.id), row = byId.get(id), arxivId = arxivOf(w.doi);
    const paper: Paper = row ? fromRow(row) : {
      id, title: w.display_name ?? "(untitled)", year: w.publication_year ?? 0, citedBy: w.cited_by_count ?? 0,
      url: urlFor(id, arxivId, w.doi ?? undefined), inSnapshot: false,
      ...(arxivId ? { arxivId } : {}), ...(w.doi ? { doi: w.doi.replace("https://doi.org/", "") } : {}),
    };
    return { paper, refs: (w.referenced_works ?? []).map(short) };
  }

  /** Resolve works by id (cache → OpenAlex in batches of ≤100). Ids OpenAlex doesn't know are left out. */
  async works(ids: WorkId[]): Promise<Map<WorkId, Work>> {
    const out = new Map<WorkId, Work>(), missing: WorkId[] = [];
    await Promise.all([...new Set(ids)].map(async (id) => {
      const row = byId.get(id); // ponytail: snapshot keeps only the top-3 refs, which is all the tracer expands past level 0
      if (row) return void out.set(id, { paper: fromRow(row), refs: row.top3RefIds });
      const hit = await this.store.get(`work:${id}`);
      if (hit) out.set(id, JSON.parse(hit)); else missing.push(id);
    }));
    for (let i = 0; i < missing.length; i += 100) {
      const batch = missing.slice(i, i + 100);
      const r = await this.api("/works", { filter: `openalex:${batch.join("|")}`, select: SELECT, per_page: 100 });
      for (const w of r.results) {
        const work = this.toWork(w);
        out.set(work.paper.id, work);
        await this.store.put(`work:${work.paper.id}`, JSON.stringify(work), { expirationTtl: 30 * 86400 });
      }
    }
    return out;
  }

  /** Title, arXiv id, DOI or OpenAlex id → one work. Snapshot exact/fuzzy title → id/DOI lookup → OpenAlex search. */
  async resolve(query: string): Promise<Work | null> {
    const q = query.trim();
    if (!q) return null;
    const oa = q.match(/(?:openalex\.org\/)?(W\d+)$/i)?.[1];
    if (oa) return (await this.works([oa.toUpperCase()])).get(oa.toUpperCase()) ?? null;
    const arxiv = q.match(/(?:arxiv\.org\/(?:abs|pdf)\/|arxiv:)?(\d{4}\.\d{4,5})(?:v\d+)?$/i)?.[1];
    const fromSnapshot = arxiv && byArxivId.get(arxiv);
    if (fromSnapshot) return { paper: fromRow(fromSnapshot), refs: fromSnapshot.top3RefIds };
    const doi = arxiv ? `10.48550/arxiv.${arxiv}` : q.match(/(10\.\d{4,9}\/\S+)$/)?.[1];
    if (doi) {
      const id = doi.toLowerCase();
      return this.lookup(`doi:${id}`, { filter: `doi:${id}` });
    }
    const exact = byTitle.get(norm(q)) ?? this.searchSnapshot(q, 1)[0];
    if (exact) return (await this.works([exact.id])).get(exact.id) ?? null;
    return this.lookup(`title:${q.toLowerCase()}`, { search: q });
  }

  private async lookup(key: string, params: Record<string, string>): Promise<Work | null> {
    const cacheKey = `paper-lookup:${key}`;
    const hit = await this.store.get(cacheKey);
    if (hit) return JSON.parse(hit);
    const r = await this.api("/works", { ...params, select: SELECT, per_page: 1 });
    if (!r.results[0]) return null;
    const work = this.toWork(r.results[0]);
    await this.store.put(cacheKey, JSON.stringify(work), { expirationTtl: 7 * 86400 });
    return work;
  }

  /** The abstract, rebuilt from OpenAlex's inverted index (cached). Undefined when OpenAlex has none. */
  async abstract(id: WorkId): Promise<string | undefined> {
    const key = `abstract:${id}`, hit = await this.store.get(key);
    if (hit !== null) return hit || undefined;
    const inv: Record<string, number[]> | null = (await this.api(`/works/${id}`, { select: "abstract_inverted_index" })).abstract_inverted_index;
    const words: string[] = [];
    for (const [w, at] of Object.entries(inv ?? {})) for (const i of at) words[i] = w;
    const text = words.filter(Boolean).join(" ");
    await this.store.put(key, text, { expirationTtl: 30 * 86400 });
    return text || undefined;
  }

  /** Snapshot rows whose title contains every query word, most-cited first. */
  searchSnapshot(q: string, limit: number): Paper[] {
    const words = norm(q).split(" ").filter(Boolean);
    if (!words.length) return [];
    return rows.filter((r) => { const t = norm(r.title); return words.every((w) => t.includes(w)); })
      .slice(0, limit).map(fromRow); // rows are already sorted by citedBy desc
  }

  /** Most-cited snapshot papers on one branch. */
  topOfBranch(branch: Branch, limit: number): Paper[] {
    return rows.filter((r) => r.branch === branch).slice(0, limit).map(fromRow);
  }

  /** Snapshot papers matching any goal word (≥4 letters), for picking branches. */
  matchAny(q: string, limit: number): Paper[] {
    const words = norm(q).split(" ").filter((w) => w.length >= 4);
    return rows.filter((r) => { const t = norm(r.title); return words.some((w) => t.includes(w)); }).slice(0, limit).map(fromRow);
  }

  async search(q: string, limit: number): Promise<Paper[]> {
    const local = this.searchSnapshot(q, limit);
    if (local.length >= limit) return local;
    const r = await this.api("/works", { search: q, select: SELECT, per_page: limit });
    // OpenAlex often lists a conference and an arXiv record of one paper: keep the first (snapshot or most relevant).
    const seen = new Set(local.map((p) => norm(p.title)));
    const more = r.results.map((w: any) => this.toWork(w).paper).filter((p: Paper) => !seen.has(norm(p.title)) && seen.add(norm(p.title)));
    return [...local, ...more].slice(0, limit);
  }
}
