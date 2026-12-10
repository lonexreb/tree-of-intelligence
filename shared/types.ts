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

export interface LineageEdge { from: WorkId; to: WorkId; weight: number; } // from = child (newer), to = reference (older); weight 0..1 among siblings
export interface Lineage {
  seed: WorkId;
  nodes: Paper[];
  edges: LineageEdge[];
  mainLine: WorkId[];                   // seed → … → oldest, following the top-1 reference each hop
  oldestYear: number;
  stoppedBecause: "no-references" | "year-floor" | "max-depth" | "max-nodes";
  generatedAt: string;                  // ISO
}

export type CardKind = "hook" | "intuition" | "definition" | "derivation-step" | "example" | "check" | "connect";
export interface MicroCard { kind: CardKind; title: string; body: string; math?: string; answer?: string; } // body ≤ 40 words
export interface MicroLesson { paper: Paper; cards: MicroCard[]; model: string; cached: boolean; }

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
  | { view: "trace"; lineage: Lineage }
  | { view: "cards"; lesson: MicroLesson }
  | { view: "roadmap"; roadmap: Roadmap }
  | { view: "path"; path: StudyPath }
  | { view: "tree"; highlight?: WorkId[]; pathId?: string };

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

export type PanelPayload = WorkspacePayload | WidgetPayload;
