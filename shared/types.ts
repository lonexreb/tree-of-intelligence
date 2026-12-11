export type WorkId = string;            // OpenAlex short id, e.g. "W2963403868"
export interface Paper {
  id: WorkId;
  title: string;
  year: number;
  citedBy: number;                      // OpenAlex cited_by_count
  arxivId?: string;                     // "1706.03762"
  doi?: string;
  url: string;                          // landing page (arXiv/alphaXiv/DOI)
  branch?: Branch;                      // roadmap branch, if known
  inSnapshot: boolean;
}
export type Branch =
  | "foundations" | "linear-algebra" | "probability" | "optimization"
  | "nlp-pre-transformer" | "attention-transformers" | "pretraining" | "midtraining"
  | "post-training-alignment" | "rl" | "reasoning" | "serving-inference" | "vision" | "other";

export interface CitationEvidence {
  sourceUrl: string; sourceVersion: string; sha256: string; parserVersion: string;
  coverage: "complete" | "partial";
  references: { id: WorkId; count: number; locators: string[] }[];
  excludedReferences: number;
  excludedMaxCount?: number; // An unresolved stronger/tied reference blocks continuation.
}
export interface LineageEdge {
  from: WorkId; to: WorkId; weight: number;
  occurrences?: number; tied?: boolean;
  evidence?: { sourceUrl: string; sourceVersion: string; locators: string[] };
} // child → reference; weight normalized over displayed siblings
export interface Lineage {
  seed: WorkId;
  nodes: Paper[];
  edges: LineageEdge[];
  mainLine: WorkId[];                   // seed → … → oldest, following the top-1 reference each hop
  oldestYear: number;
  stoppedBecause: "no-references" | "year-floor" | "max-depth" | "max-nodes" | "missing-evidence" | "partial-evidence" | "cycle" | "out-of-corpus";
  rankingBasis?: "in-paper-occurrences" | "global-citations";
  rankingScope?: "matched-current-corpus";
  evidenceSummary?: { paperId: WorkId; matchedReferences: number; excludedReferences: number; excludedMaxCount?: number; sourceUrl: string; sourceVersion: string }[];
  yearFloor?: number;
  stopPaperId?: WorkId;
  generatedAt: string;                  // ISO
}

export type CardKind = "hook" | "intuition" | "example" | "definition" | "notice" | "derivation" | "algorithm" | "misconception" | "check" | "connect";
// One small diagram per card (Bruno style). All limits are enforced by zod; an over-limit diagram is dropped, the card kept.
export type Diagram =
  | { type: "loop"; a: string; b: string; arrows: { label: string; dir: "a->b" | "b->a" }[] }                       // ≤3 arrows
  | { type: "grid"; rows: number; cols: number; cells?: { r: number; c: number; label?: string; kind?: "start" | "goal" | "bad" | "wall" | "new" }[];
      arrows?: { r: number; c: number; dir: "u" | "d" | "l" | "r" }[] }                                              // ≤5×5
  | { type: "graph"; nodes: { id: string; label: string }[]; edges: { from: string; to: string; label?: string }[] } // ≤6 nodes
  | { type: "cycle"; steps: string[] }                                                                              // 2–4 steps
  | { type: "table"; head: string[]; rows: string[][]; highlight?: [number, number] }                              // ≤4×4
  | { type: "curve"; points: number[]; label: string }                                                              // ≤40 points
  | { type: "steps"; lines: { expr: string; why: string }[] };                                                      // ≤6 lines, one revealed per tap
export interface MicroCard {
  kind: CardKind; title: string;
  body: string;                         // ≤ 40 words, ≤ 2 sentences
  plain?: string;                       // definition cards: the plain-English restatement
  math?: string;                        // unicode math; symbols must be introduced on an earlier card
  diagram?: Diagram; caption?: string;  // caption stands alone: what to look at
  question?: { n: number; ask: string; answer: string; type: "conceptual" | "computational" | "derivation" | "reflective" }; // check cards
}
export interface LessonSource { id: string; label: string; url: string; page?: number; section: string; }
export interface ReadingChapter {
  id: string; title: string; question: string; explanation: string;
  diagram: Diagram; caption: string; sourceIds: string[];
  kind: "paper" | "worked-example" | "critical-reading";
}
export interface PaperReading {
  revision: string; language: "en"; sourceUrl: string; sourceVersion: string;
  provenance: string; sources: LessonSource[]; chapters: ReadingChapter[];
}
export interface LessonVideo {
  status: "unavailable" | "idle" | "queued" | "processing" | "ready" | "failed" | "unknown";
  message: string; revision: string;
  url?: string; pageUrl?: string; videoId?: string; sessionId?: string;
}
export interface MicroLesson {
  paper: Paper; cards: MicroCard[]; model: string; cached: boolean;
  reading?: PaperReading; video?: LessonVideo;
}

export interface RoadmapStage { label: string; branch: Branch; papers: Paper[]; }
export interface Roadmap { goal: string; stages: RoadmapStage[]; }

export type PathStatus = "todo" | "learning" | "done";
// Socratic-tutor levels: 0 unaware · 1 heard of it · 2 can follow along · 3 can do with help · 4 can do independently · 5 can teach it / edge cases
export type SkillLevel = 0 | 1 | 2 | 3 | 4 | 5;
export interface LevelCheck { at: string; level: SkillLevel; evidence: string; } // evidence = one line of what the user actually showed
export interface PathItem {
  paper: Paper; status: PathStatus; addedAt: string;
  level: SkillLevel;                    // default 0; status derives from it: 0 → todo, 1–3 → learning, ≥ target → done
  checks: LevelCheck[];                 // newest last; a raise needs ≥2 checks (tutor rule)
  due?: string;                         // spaced-review date (ISO); set on each check: +1d, +3d, +7d by level
}
export interface StudyPath {
  pathId: string; title: string; goal: string; branches: Branch[]; items: PathItem[]; updatedAt: string;
  targetLevel: 4 | 5;                   // tutor default 4; 5 if the user asked for full mastery
  overall: number;                      // 0..1 = mean(level) / targetLevel, capped at 1 — drives the skill-map header bar
}

// Widget view selection: every render tool returns structuredContent with `view`.
export type WidgetPayload =
  | { view: "trace"; lineage: Lineage; levels?: TraceLevels }
  | { view: "cards"; lesson: MicroLesson }
  | { view: "roadmap"; roadmap: Roadmap }
  | { view: "path"; path: StudyPath }
  | { view: "tree"; highlight?: WorkId[]; pathId?: string };

// Where the signed-in learner is on this lineage (from their study path); drives node glow on the banyan.
export interface TraceLevels { byId: Record<WorkId, SkillLevel>; focus?: WorkId; due: WorkId[]; }

// Adaptive learning: one per signed-in user, KV `learner:{userId}`. Never holds raw chat or email.
export interface LearnerProfile {
  userId: string;                       // opaque hash of the GitHub user id
  background?: string;                  // newest `learnerContext` from ChatGPT, ≤ 300 chars
  goal?: string;
  misconceptions: { paperId: WorkId; text: string; at: string }[]; // newest last, capped at 20
  checks: { right: number; wrong: number };                          // check-question outcomes
  cardUsage: { opened: number; revealedEarly: number };
  updatedAt: string;
}
export type InteractionEvent = "card_open" | "reveal_early" | "check_answer";

export interface NewPaperEvent { arxivId: string; title: string; branch: Branch; url: string; why: string; } // MCP Events payload

/** The transport envelope only. Research-specific types belong to the teammate. */
export interface WorkspacePayload {
  schemaVersion: "1.0";
  view: "empty";
  title: string;
  data: Record<string, unknown>;
}

export const PANEL_URI = "ui://tree-of-intelligence/research-panel";

export function isWorkspacePayload(value: unknown): value is WorkspacePayload {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<WorkspacePayload>;
  return p.schemaVersion === "1.0" && p.view === "empty" &&
    typeof p.title === "string" && !!p.data && typeof p.data === "object" && !Array.isArray(p.data);
}

export interface DemoMetadata {
  source: "bundled-fixture";
  label: "Demo · sample data, not live research";
}
export type PanelPayload = WorkspacePayload | (WidgetPayload & { demo?: DemoMetadata });
