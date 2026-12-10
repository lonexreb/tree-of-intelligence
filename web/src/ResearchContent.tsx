import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { Reveal } from "./motion";
import type { App } from "@modelcontextprotocol/ext-apps";
import type { DemoMetadata, Lineage, Paper, TraceLevels, WidgetPayload } from "../../shared/types";
import { BanyanAscii, toTraceModel } from "./ascii/BanyanAscii";
import { CardsView, PathView, RoadmapView, TreeView, saveToPath, setSendMessage, teachPaper, type Call } from "./views";
import { actionError } from "./LessonReading";
import type { WorkspaceBridge } from "./bridge";
declare global {
  interface Window { openai?: { widgetState?: any; setWidgetState?: (s: any) => void } }
}
const pathId = () => window.openai?.widgetState?.pathId as string | undefined;
function TraceView({ lineage, levels, query, fresh, app, call, demo }: { lineage: Lineage; levels?: TraceLevels; query?: string; fresh: boolean; app: App; call: Call; demo?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [sel, setSel] = useState<Paper | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (f: () => Promise<unknown>, done?: string) => {
    if (demo || busy) return;
    setBusy(true); setNote("");
    try { await f(); if (done) setNote(done); }
    catch (error) { setNote(actionError(error)); }
    finally { setBusy(false); }
  };
  const byId = new Map(lineage.nodes.map((p) => [p.id, p]));
  const main = lineage.mainLine.map((id) => byId.get(id)).filter(Boolean) as Paper[];

  useEffect(() => {
    const canvas = ref.current!;
    const r = new BanyanAscii(canvas, {
      mode: app.getHostContext()?.displayMode === "fullscreen" ? "fullscreen" : "inline",
      seed: 7,
      onSelect: (n: any) => {
        const p: Paper = n.paper ?? byId.get(n.id);
        setSel(p);
        app.updateModelContext({
          content: [{ type: "text", text: `User is viewing: ${p.title} (${p.year})` }],
          structuredContent: { paperId: p.id },
        } as any).catch(() => {});
      },
    }) as BanyanAscii & { opts: { mode: string } };
    const model = toTraceModel(lineage, query, levels);
    // Cards use this for their "root of <seed>" breadcrumb.
    window.openai?.setWidgetState?.({ ...(window.openai.widgetState ?? {}), [demo ? "lastDemoSeedTitle" : "lastSeedTitle"]: byId.get(lineage.seed)?.title });
    // Animate only on a new result; remounts and restores show the final state.
    const seen = window.openai?.widgetState?.lastAnimatedSeed === lineage.seed;
    if (fresh && !seen) {
      r.play(model);
      window.openai?.setWidgetState?.({ ...(window.openai.widgetState ?? {}), lastAnimatedSeed: lineage.seed });
    } else r.showFinal(model);

    const ro = new ResizeObserver(() => r.resize());
    ro.observe(canvas.parentElement!);
    const onHostContext = () => {
      const mode = app.getHostContext()?.displayMode === "fullscreen" ? "fullscreen" : "inline";
      if (r.opts.mode !== mode) { r.opts.mode = mode; r.resize(); }
    };
    app.addEventListener("hostcontextchanged", onHostContext);
    return () => { app.removeEventListener("hostcontextchanged", onHostContext); ro.disconnect(); r.destroy(); };
  }, [lineage, levels]);

  const oldest = main[main.length - 1];
  return (
    <div style={{ position: "relative" }}>
      <canvas
        ref={ref}
        role="img"
        aria-label={`Lineage of ${byId.get(lineage.seed)?.title}, traced back to ${oldest?.year}.`}
      />
      <ol className="sr-only">
        {main.map((p) => <li key={p.id}>{p.year} {p.title}{levels?.byId[p.id] !== undefined ? `, your level ${levels.byId[p.id]} of 5${levels.due.includes(p.id) ? ", review due" : ""}${levels.focus === p.id ? ", current focus" : ""}` : ""}</li>)}
      </ol>
      <AnimatePresence>{sel && (
        <Reveal key={sel.id} className="pop-shell"><div className="pop" role="dialog" aria-label={sel.title}>
          <b>{sel.title}</b>
          <span>{sel.year} · {sel.citedBy.toLocaleString()} citations</span>
          <a href={sel.url} target="_blank" rel="noreferrer">Source</a>
          <button className="act" disabled={demo || busy} onClick={() => void act(() => teachPaper(call, sel.id, sel.title))}>Teach me</button>
          <button className="act" disabled={demo || busy} onClick={() => void act(() => saveToPath(call, sel.id, pathId()), "Saved")}>Save</button>
          {sel.id !== lineage.seed && <button className="act" disabled={demo || busy} onClick={() => void act(() => call("trace_lineage", { paper: sel.id }))}>Trace this</button>}
          {note && <span role="status">{note}</span>}
          <button onClick={() => { setSel(null); setNote(""); }} aria-label="Close">×</button>
        </div></Reveal>
      )}</AnimatePresence>
    </div>
  );
}

/** Main's research view router, connected to the plugin's single App instance. */
export function ResearchContent({ payload: p, bridge }: { payload: WidgetPayload & { demo?: DemoMetadata }; bridge: WorkspaceBridge }) {
  const demo = !!p.demo;
  const [, setMessageReady] = useState(false);
  useEffect(() => {
    const app = bridge.app;
    setSendMessage(app.getHostCapabilities()?.message
      ? text => app.sendMessage({ role: "user", content: [{ type: "text", text }] }) : null);
    setMessageReady(true);
    return () => setSendMessage(null);
  }, [bridge]);
  const call: Call = async (name, args) => {
    const sc = await bridge.call(name, args);
    const result = sc as { path?: { pathId?: string } } | undefined;
    if (result?.path?.pathId) window.openai?.setWidgetState?.({ ...(window.openai.widgetState ?? {}), pathId: result.path.pathId });
    return sc;
  };
  // Sample and live payloads must not share cached search results or saved-card state.
  return <div className="research-content" key={demo ? "demo" : "research"}>
    {p.view === "trace" ? <TraceView lineage={p.lineage} levels={p.levels} query={bridge.query} fresh={true} app={bridge.app} call={call} demo={demo} /> :
      p.view === "path" ? <PathView key={p.path.pathId} path={p.path} call={call} demo={demo} /> :
      p.view === "cards" ? <CardsView key={p.lesson.paper.id} lesson={p.lesson} call={call} pathId={pathId()} demo={demo} /> :
      p.view === "roadmap" ? <RoadmapView roadmap={p.roadmap} call={call} demo={demo} /> : <TreeView call={call} demo={demo} />}
  </div>;
}
