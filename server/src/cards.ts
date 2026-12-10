// Bruno-style micro-lessons (plugin/skills/bruno-micro-lesson/SKILL.md). The host model (ChatGPT / Codex) writes the cards;
// this file gives it the brief and enforces the skill's hard limits. A bad diagram is dropped, never the card. No API key.
import { z } from "zod";
import type { Diagram, MicroCard, Paper } from "../../shared/types.ts";

const KINDS = ["hook", "intuition", "example", "definition", "notice", "derivation", "algorithm", "misconception", "check", "connect"] as const;
const label = z.string().min(1).max(40);
export const diagramSchema: z.ZodType<Diagram> = z.union([
  z.object({ type: z.literal("loop"), a: label, b: label, arrows: z.array(z.object({ label, dir: z.enum(["a->b", "b->a"]) })).min(1).max(3) }),
  z.object({ type: z.literal("grid"), rows: z.number().int().min(1).max(5), cols: z.number().int().min(1).max(5),
    cells: z.array(z.object({ r: z.number().int().min(0).max(4), c: z.number().int().min(0).max(4), label: label.optional(), kind: z.enum(["start", "goal", "bad", "wall", "new"]).optional() })).max(7).optional(),
    arrows: z.array(z.object({ r: z.number().int().min(0).max(4), c: z.number().int().min(0).max(4), dir: z.enum(["u", "d", "l", "r"]) })).max(25).optional() }),
  z.object({ type: z.literal("graph"), nodes: z.array(z.object({ id: label, label })).min(2).max(6), edges: z.array(z.object({ from: label, to: label, label: label.optional() })).max(7) }),
  z.object({ type: z.literal("cycle"), steps: z.array(label).min(2).max(4) }),
  z.object({ type: z.literal("table"), head: z.array(label).min(1).max(4), rows: z.array(z.array(label).max(4)).min(1).max(4), highlight: z.tuple([z.number().int(), z.number().int()]).optional() }),
  z.object({ type: z.literal("curve"), points: z.array(z.number()).min(2).max(40), label }),
  z.object({ type: z.literal("steps"), lines: z.array(z.object({ expr: z.string().min(1).max(80), why: z.string().min(1).max(40) })).min(1).max(6) }),
]) as z.ZodType<Diagram>;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
export const cardSchema = z.object({
  kind: z.enum(KINDS), title: z.string().min(1).max(80),
  body: z.string().min(1).refine((s) => words(s) <= 40, "body over 40 words"),
  plain: z.string().optional(), math: z.string().optional(), caption: z.string().optional(),
  diagram: z.unknown().optional().describe("Optional, one of the skill's diagram types: loop, grid, graph, cycle, table, curve, steps"),
  question: z.object({ n: z.number().int().min(1), ask: z.string().min(1), answer: z.string().min(1), type: z.enum(["conceptual", "computational", "derivation", "reflective"]) }).optional(),
});

/** Drop nulls, keep a diagram only if it passes its limits. */
const clean = (v: any): any => Array.isArray(v) ? v.map(clean) : v && typeof v === "object"
  ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, clean(x)])) : v;

/** Validate a lesson against the Bruno hard limits. Returns the usable cards and what is still wrong. */
export function checkLesson(raw: unknown): { cards: MicroCard[]; problems: string[] } {
  const problems: string[] = [];
  const list = Array.isArray((raw as any)?.cards) ? (raw as any).cards : [];
  const cards: MicroCard[] = [];
  list.forEach((c: unknown, i: number) => {
    const r = cardSchema.safeParse(clean(c));
    if (!r.success) return void problems.push(`card ${i + 1}: ${r.error.issues.map((x) => x.message).join("; ")}`);
    const { diagram, ...card } = r.data;
    const d = diagram === undefined ? undefined : diagramSchema.safeParse(diagram);
    cards.push(d?.success ? { ...card, diagram: d.data } : card); // ponytail: over-limit diagram silently dropped, per the skill
  });
  if (cards.length < 4 || cards.length > 6) problems.push(`need 4-6 cards, got ${cards.length}`);
  if (!cards.some((c) => c.kind === "check" && c.question)) problems.push("no check card with a numbered question");
  if (cards[0] && cards[0].kind !== "hook") problems.push("first card must be the hook");
  return { cards, problems };
}

export type Depth = "new" | "some" | "expert";
export interface LessonInput { paper: Paper; abstract?: string; refs: Paper[]; depth: Depth; learnerNote?: string; misconceptions?: string[] }

export function lessonBrief(i: LessonInput): string {
  return [
    `Paper: "${i.paper.title}" (${i.paper.year}).`,
    i.abstract ? `Abstract: ${i.abstract.slice(0, 1800)}` : "No abstract available: teach only what the title and references make certain.",
    i.refs.length ? `It builds on: ${i.refs.map((r) => `"${r.title}" (${r.year})`).join("; ")}.` : "",
    `Learner depth: ${i.depth} (new = no background, some = knows ML basics, expert = wants the derivation).`,
    i.learnerNote ? `About this learner: ${i.learnerNote}` : "",
    i.misconceptions?.length ? `This learner has shown these misconceptions; aim the misconception card at one of them: ${i.misconceptions.join(" | ")}` : "",
    "Write 4-6 cards in the skill's order, starting with the hook and including one check card with question.n = 1. Never invent results, numbers or citations. Then call show_lesson with the paperId and the cards.",
  ].filter(Boolean).join("\n");
}
