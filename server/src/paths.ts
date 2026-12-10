// Study paths and learner profiles for signed-in users. Tutor rules (plugin/skills/socratic-tutor):
// levels are earned (a raise needs ≥2 checks at or above it), a failed review lowers at once, spaced review via `due`.
import type { InteractionEvent, LearnerProfile, Paper, PathItem, SkillLevel, StudyPath, TraceLevels, WorkId } from "../../shared/types.ts";
import type { Store } from "./papers.ts";

const DAY = 86400_000;
export const dueAfter = (level: number) => (level <= 2 ? 1 : level === 3 ? 3 : 7) * DAY;
export const statusOf = (level: number, target: number): PathItem["status"] => (level === 0 ? "todo" : level >= target ? "done" : "learning");
const overallOf = (items: PathItem[], target: number) => items.length ? Math.min(1, items.reduce((s, i) => s + i.level, 0) / items.length / target) : 0;
const isDue = (i: PathItem, now: number) => !!i.due && Date.parse(i.due) <= now;

export interface SaveInput {
  pathId?: string; paper: Paper; attemptId: string; level?: SkillLevel; evidence?: string;
  targetLevel?: 4 | 5; title?: string; misconception?: string;
}

export class Learners {
  private store: Store; private userId: string; private now: () => number;
  constructor(store: Store, userId: string, now = () => Date.now()) { this.store = store; this.userId = userId; this.now = now; }
  private k = (s: string) => `${s}:${this.userId}`;
  private async json<T>(key: string): Promise<T | null> { const v = await this.store.get(key); return v ? JSON.parse(v) as T : null; }

  async profile(): Promise<LearnerProfile> {
    return (await this.json<LearnerProfile>(this.k("learner"))) ?? {
      userId: this.userId, misconceptions: [], checks: { right: 0, wrong: 0 }, cardUsage: { opened: 0, revealedEarly: 0 }, updatedAt: new Date(this.now()).toISOString(),
    };
  }
  private async saveProfile(p: LearnerProfile) { p.updatedAt = new Date(this.now()).toISOString(); await this.store.put(this.k("learner"), JSON.stringify(p)); }

  /** Keep only the newest ChatGPT-supplied summary; never raw chat. */
  async noteContext(text?: string) {
    if (!text?.trim()) return;
    const p = await this.profile();
    p.background = text.trim().slice(0, 300);
    await this.saveProfile(p);
  }

  async pathIds(): Promise<string[]> { return (await this.json<string[]>(this.k("paths"))) ?? []; }
  async path(pathId?: string): Promise<StudyPath | null> {
    const id = pathId ?? (await this.pathIds()).at(-1);
    return id ? this.json<StudyPath>(`path:${this.userId}:${id}`) : null;
  }

  /** Idempotent by attemptId: a replay returns the stored result without applying twice. */
  async save(i: SaveInput): Promise<StudyPath> {
    const attemptKey = `attempt:${this.userId}:${i.attemptId}`;
    const done = await this.json<{ pathId: string }>(attemptKey);
    if (done) return (await this.path(done.pathId))!;
    if (i.level !== undefined && !i.evidence?.trim()) throw new Error("A level needs evidence: one line of what the learner actually showed.");

    const nowIso = new Date(this.now()).toISOString();
    let path = i.pathId ? await this.path(i.pathId) : null;
    if (i.pathId && !path) throw new Error(`No study path "${i.pathId}".`);
    if (!path) {
      const pathId = `p-${crypto.randomUUID().slice(0, 8)}`;
      path = { pathId, title: i.title ?? i.paper.title, goal: i.title ?? i.paper.title, branches: [], items: [], updatedAt: nowIso, targetLevel: i.targetLevel ?? 4, overall: 0 };
      await this.store.put(this.k("paths"), JSON.stringify([...(await this.pathIds()), pathId]));
    }
    if (i.targetLevel) path.targetLevel = i.targetLevel;
    let item = path.items.find((x) => x.paper.id === i.paper.id);
    if (!item) { item = { paper: i.paper, status: "todo", addedAt: nowIso, level: 0, checks: [] }; path.items.push(item); }
    if (i.paper.branch && !path.branches.includes(i.paper.branch)) path.branches.push(i.paper.branch);

    const profile = await this.profile();
    if (i.level !== undefined) {
      const before = item.level;
      item.checks.push({ at: nowIso, level: i.level, evidence: i.evidence!.trim().slice(0, 200) });
      if (i.level < before) item.level = i.level;                                    // failed review: lower now
      else if (i.level > before && item.checks.filter((c) => c.level >= i.level!).length >= 2) item.level = i.level; // earned
      item.due = new Date(this.now() + dueAfter(item.level)).toISOString();
      if (i.level >= before) profile.checks.right++; else profile.checks.wrong++;
    }
    if (i.misconception?.trim()) {
      profile.misconceptions = [...profile.misconceptions, { paperId: i.paper.id, text: i.misconception.trim().slice(0, 160), at: nowIso }].slice(-20);
    }
    for (const x of path.items) x.status = statusOf(x.level, path.targetLevel);
    path.overall = overallOf(path.items, path.targetLevel);
    path.updatedAt = nowIso;
    await this.store.put(`path:${this.userId}:${path.pathId}`, JSON.stringify(path));
    await this.saveProfile(profile);
    await this.store.put(attemptKey, JSON.stringify({ pathId: path.pathId }), { expirationTtl: 30 * 86400 });
    return path;
  }

  /** Card events from the widget. Idempotent by attemptId. */
  async log(attemptId: string, event: InteractionEvent, correct?: boolean) {
    const key = `attempt:${this.userId}:${attemptId}`;
    if (await this.store.get(key)) return;
    const p = await this.profile();
    if (event === "card_open") p.cardUsage.opened++;
    if (event === "reveal_early") p.cardUsage.revealedEarly++;
    if (event === "check_answer" && correct !== undefined) correct ? p.checks.right++ : p.checks.wrong++;
    await this.saveProfile(p);
    await this.store.put(key, "1", { expirationTtl: 30 * 86400 });
  }

  /** Levels for the papers on a lineage, across all the learner's paths (highest level wins). */
  async levelsFor(ids: WorkId[]): Promise<TraceLevels | undefined> {
    const items = new Map<WorkId, PathItem>();
    let target = 4;
    for (const id of await this.pathIds()) {
      const p = await this.path(id);
      if (!p) continue;
      target = p.targetLevel;
      for (const it of p.items) if (!items.has(it.paper.id) || items.get(it.paper.id)!.level < it.level) items.set(it.paper.id, it);
    }
    const on = ids.map((id) => items.get(id)).filter((x): x is PathItem => !!x);
    if (!on.length) return undefined;
    const now = this.now();
    const focus = on.filter((i) => i.level < target && !isDue(i, now)).sort((a, b) => a.level - b.level)[0];
    return { byId: Object.fromEntries(on.map((i) => [i.paper.id, i.level])), focus: focus?.paper.id, due: on.filter((i) => isDue(i, now)).map((i) => i.paper.id) };
  }

  /** One line for the model: what to adapt to next. */
  async note(paperIds: WorkId[] = []): Promise<string> {
    const p = await this.profile();
    const mis = p.misconceptions.filter((m) => !paperIds.length || paperIds.includes(m.paperId)).slice(-3).map((m) => m.text);
    const total = p.checks.right + p.checks.wrong;
    const parts = [
      p.background && `Learner: ${p.background}`,
      mis.length && `Known misconceptions: ${mis.join("; ")}`,
      total >= 3 && `Check accuracy ${Math.round((100 * p.checks.right) / total)}% over ${total}`,
      p.cardUsage.opened >= 5 && p.cardUsage.revealedEarly / p.cardUsage.opened > 0.3 && "Often reveals answers before trying: ask first, reveal later",
    ].filter(Boolean);
    return parts.length ? parts.join(". ") + "." : "";
  }
}
