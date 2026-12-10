import { ResearchContent } from "./ResearchContent";
import type { PanelPayload } from "../../shared/types.ts";
import type { WorkspaceBridge } from "./bridge";

/** Teammate's UI entrypoint. Research views from main are routed through ResearchContent.
 * payload.data is intentionally empty; bridge.app.callServerTool talks to MCP.
 */
export function Content({ payload, bridge }: { payload: PanelPayload; bridge: WorkspaceBridge }) {
  if (payload.view !== "empty") return <ResearchContent payload={payload} bridge={bridge} />;
  return <section className="content-slot" aria-label="Research workspace">
    <div className="empty-state">
      <span className="seed" aria-hidden="true">＋</span>
      <h2>Your workspace starts here</h2>
      <p>Ready for your research.</p>
    </div>
  </section>;
}
