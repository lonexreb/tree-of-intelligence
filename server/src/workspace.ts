import type { WorkspacePayload } from "../../shared/types.ts";

/** Backend handoff: replace the data provider here; no research fixtures in the shell. */
export async function getWorkspace(): Promise<WorkspacePayload> {
  return { schemaVersion: "1.0", view: "empty", title: "Tree of Intelligence", data: {} };
}
