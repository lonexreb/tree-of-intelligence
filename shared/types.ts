/** The transport envelope only. Research-specific types belong to the teammate. */
export interface WorkspacePayload {
  schemaVersion: "1.0";
  view: string;
  title: string;
  data: Record<string, unknown>;
}

export const PANEL_URI = "ui://tree-of-intelligence/research-panel";

export function isWorkspacePayload(value: unknown): value is WorkspacePayload {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<WorkspacePayload>;
  return p.schemaVersion === "1.0" && typeof p.view === "string" &&
    typeof p.title === "string" && !!p.data && typeof p.data === "object" && !Array.isArray(p.data);
}
