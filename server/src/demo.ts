import trace from "../../web/fixtures/trace_attention.json" with { type: "json" };
import cards from "../../web/fixtures/cards_attention.json" with { type: "json" };
import roadmap from "../../web/fixtures/roadmap_rl.json" with { type: "json" };
import path from "../../web/fixtures/path_skillmap.json" with { type: "json" };
import { DEMO_LABEL, type DemoView } from "../../shared/demo.ts";
import type { DemoMetadata, WidgetPayload } from "../../shared/types.ts";

// Samples are deliberately separate from the teammate's live research providers.
const fixtures = { trace, cards, roadmap, path, tree: { view: "tree" } };
export function getDemoView(view: DemoView): WidgetPayload & { demo: DemoMetadata } {
  return {
    ...structuredClone(fixtures[view]) as WidgetPayload,
    demo: { source: "bundled-fixture", label: DEMO_LABEL },
  };
}
