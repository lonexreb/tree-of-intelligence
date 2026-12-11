import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { PanelPayload } from "../../shared/types.ts";
import { createBridge, type WorkspaceBridge } from "./bridge";
import { Content } from "./Content";
import { AnimatePresence, MotionConfig } from "motion/react";
import { Reveal, ViewFrame } from "./motion";
import { DEMO_VIEWS, DEMO_VIEW_LABELS, type DemoView } from "../../shared/demo.ts";

function Workspace() {
  const [payload, setPayload] = useState<PanelPayload | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const bridge = useRef<WorkspaceBridge | null>(null);
  useEffect(() => {
    let mounted = true;
    const connection = createBridge(p => { if (mounted) setPayload(p); }, s => { if (mounted) setStatus(s); });
    bridge.current = connection;
    void connection.connect().catch(e => { if (mounted) { setStatus("Not connected"); setError(e.message); } });
    return () => { mounted = false; void connection.close(); };
  }, []);
  const refresh = async () => {
    setBusy(true); setError("");
    try { await bridge.current?.refresh(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const openDemo = async (view: DemoView) => {
    setBusy(true); setError("");
    try { await bridge.current?.call("open_demo_view", { view }); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const demo = payload && payload.view !== "empty" ? payload.demo : undefined;
  const publicHost = document.documentElement.hasAttribute("data-public-host");
  const workspaceContent = payload && bridge.current
    ? <Content payload={payload} bridge={bridge.current} />
    : <section className="content-slot" aria-label="Research workspace"><p className="waiting">Waiting for workspace…</p></section>;
  return <main>
    <header><div><span className="eyebrow">RESEARCH WORKSPACE</span><h1>{payload?.view === "empty" ? payload.title : "Tree of Intelligence"}</h1></div>
      <button onClick={refresh} disabled={busy || status !== "Connected"} aria-label="Refresh workspace">{busy ? "Refreshing…" : "Refresh"}</button>
    </header>
    {payload && (payload.view === "empty" || demo) && <section className="demo-controls" aria-label="Demo workspace">
      <p className="demo-label">{demo?.label ?? "Explore demo views"}</p>
      <nav aria-label="Demo views">{DEMO_VIEWS.map(view => <button key={view}
        aria-pressed={!!demo && payload.view === view} disabled={busy || status !== "Connected"}
        onClick={() => void openDemo(view)}>{DEMO_VIEW_LABELS[view]}</button>)}</nav>
      <p className="demo-help">Fixed samples. Search, saving and live research are not connected.</p>
    </section>}
    <AnimatePresence initial={false}>{error && <Reveal key="error"><p className="error" role="alert">{error}</p></Reveal>}</AnimatePresence>
    {publicHost ? <div className="workspace-body">{workspaceContent}</div> : <AnimatePresence initial={false} mode="wait">
      <ViewFrame key={payload?.view ?? "loading"}>{workspaceContent}</ViewFrame>
    </AnimatePresence>}
    <footer><span className={status === "Connected" ? "dot connected" : "dot"} aria-hidden="true"/><span role="status">{status}</span></footer>
  </main>;
}
createRoot(document.getElementById("root")!).render(<MotionConfig reducedMotion="user"><Workspace /></MotionConfig>);
