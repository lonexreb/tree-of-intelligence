import type { WidgetPayload } from "../../shared/types.ts";
import { starterLineage } from "./trace_cache.ts";

export function getWorkspace(): Extract<WidgetPayload, { view: "trace" }> {
  return { view: "trace", lineage: starterLineage };
}
