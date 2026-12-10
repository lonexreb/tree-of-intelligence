import type { DemoMetadata } from "./types.ts";

export const DEMO_VIEWS = ["trace", "cards", "roadmap", "path", "tree"] as const;
export type DemoView = typeof DEMO_VIEWS[number];
export const DEMO_LABEL: DemoMetadata["label"] = "Demo · sample data, not live research";
export const DEMO_VIEW_LABELS: Record<DemoView, string> = {
  trace: "ASCII tree", cards: "Cards", roadmap: "Roadmap", path: "Study path", tree: "Paper browser",
};
