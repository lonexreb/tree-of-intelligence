import type { WorkspacePayload } from "../../shared/types.ts";
import type { WorkspaceBridge } from "./bridge";

/** Teammate's UI entrypoint. Replace this component with your views.
 * payload.data is intentionally empty; bridge.app.callServerTool talks to MCP.
 */
export function Content(_props: { payload: WorkspacePayload; bridge: WorkspaceBridge }) {
  return <section className="content-slot" aria-label="Research workspace">
    <div className="empty-state">
      <span className="seed" aria-hidden="true">＋</span>
      <h2>Your workspace starts here</h2>
      <p>Ready for your research.</p>
    </div>
  </section>;
}
