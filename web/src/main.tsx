import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { PanelPayload } from "../../shared/types.ts";
import { createBridge, type WorkspaceBridge } from "./bridge";
import { Content } from "./Content";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Reveal } from "./motion";
import { MotionTreeDemo } from "./MotionTreeDemo";

function Workspace() {
  const [payload, setPayload] = useState<PanelPayload | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showTreeDemo, setShowTreeDemo] = useState(false);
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
  return <main>
    <header><div><span className="eyebrow">RESEARCH WORKSPACE</span><h1>{payload?.view === "empty" ? payload.title : "Tree of Intelligence"}</h1></div>
      <button onClick={refresh} disabled={busy || status !== "Connected"} aria-label="Refresh workspace">{busy ? "Refreshing…" : "Refresh"}</button>
    </header>
    {payload && <div className="motion-demo-toggle">
      <button aria-expanded={showTreeDemo} aria-controls="motion-demo-panel"
        onClick={() => setShowTreeDemo(value => !value)}>Tree demo</button>
    </div>}
    <div id="motion-demo-panel">
      <AnimatePresence initial={false}>{showTreeDemo && <Reveal key="tree"><MotionTreeDemo id="motion-demo" /></Reveal>}</AnimatePresence>
    </div>
    <AnimatePresence initial={false}>{error && <Reveal key="error"><p className="error" role="alert">{error}</p></Reveal>}</AnimatePresence>
    <motion.div className="workspace-body" key={payload?.view ?? "loading"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
      {payload && bridge.current ? <Content payload={payload} bridge={bridge.current} /> : <section className="content-slot" aria-label="Research workspace"><p className="waiting">Waiting for workspace…</p></section>}
    </motion.div>
    <footer><span className={status === "Connected" ? "dot connected" : "dot"} aria-hidden="true"/><span role="status">{status}</span></footer>
  </main>;
}
createRoot(document.getElementById("root")!).render(<MotionConfig reducedMotion="user"><Workspace /></MotionConfig>);
