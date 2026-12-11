import { useEffect, useRef, useState, type MouseEvent } from "react";
import { AnimatePresence } from "motion/react";
import { Reveal } from "./motion";
import type { App } from "@modelcontextprotocol/ext-apps";
import type { DemoMetadata, Lineage, Paper, TraceLevels, WidgetPayload } from "../../shared/types";
import { BanyanAscii, toTraceModel } from "./ascii/BanyanAscii";
import { CardsView, PathView, RoadmapView, TreeView, saveToPath, setSendMessage, teach, type Call } from "./views";
import type { WorkspaceBridge } from "./bridge";
declare global {
  interface Window { openai?: { widgetState?: any; setWidgetState?: (s: any) => void } }
}
const pathId = () => window.openai?.widgetState?.pathId as string | undefined;
function PaperSearch({ call }: { call: Call }) {
  const [paper, setPaper] = useState("");
  const [tracing, setTracing] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    const query = paper.trim();
    if (!query || tracing) return;
    setTracing(true);
    setError("");
    try { await call("trace_lineage", { paper: query }); }
    catch (failure) { setError((failure as Error).message); }
    finally { setTracing(false); }
  }
  return <div className="paper-search" role="search" aria-label="Trace a paper">
    <label htmlFor="trace-paper">Paper title, arXiv ID or DOI</label>
    <div className="paper-search-row">
      <input id="trace-paper" name="paper" type="search" placeholder="e.g. Attention Is All You Need"
        value={paper} onChange={event => setPaper(event.target.value)} onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          void submit();
        }} />
      <button type="button" onClick={() => void submit()} disabled={tracing || !paper.trim()}>{tracing ? "Tracing…" : "Trace paper"}</button>
    </div>
    {tracing && <p role="status">Looking up the paper’s references…</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}

function TraceView({ lineage, levels, query, app, call, demo }: { lineage: Lineage; levels?: TraceLevels; query?: string; app: App; call: Call; demo?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lastAnimation = useRef<string>(undefined);
  const [hostContext, setHostContext] = useState(app.getHostContext());
  const [displayError, setDisplayError] = useState(false);
  const displayMode = hostContext?.displayMode === "fullscreen" ? "inline" : "fullscreen";
  const [sel, setSel] = useState<Paper | null>(null);
  const [note, setNote] = useState("");
  const [sourceError, setSourceError] = useState(false);
  const act = (f: () => Promise<unknown>, done?: string) => f().then(() => done && setNote(done), () => setNote("That failed. Try again."));
  const openSource = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (!app.getHostCapabilities()?.openLinks) return;
    event.preventDefault();
    setSourceError(false);
    try { setSourceError(!!(await app.openLink({ url: event.currentTarget.href })).isError); }
    catch { setSourceError(true); }
  };
  const byId = new Map(lineage.nodes.map((p) => [p.id, p]));
  const paper = byId.get(lineage.seed)!;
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
    const animation = `${lineage.seed}:${lineage.generatedAt}`;
    const stateKey = demo ? "lastDemoAnimation" : "lastTraceAnimation";
    const seen = (window.openai?.widgetState?.[stateKey] ?? lastAnimation.current) === animation;
    if (!seen) {
      r.play(model);
      lastAnimation.current = animation;
      window.openai?.setWidgetState?.({ ...(window.openai.widgetState ?? {}), [stateKey]: animation });
    } else r.showFinal(model);

    const ro = new ResizeObserver(() => r.resize());
    ro.observe(canvas.parentElement!);
    const onHostContext = () => {
      const mode = app.getHostContext()?.displayMode === "fullscreen" ? "fullscreen" : "inline";
      if (r.opts.mode !== mode) { r.opts.mode = mode; r.resize(); }
      setHostContext(app.getHostContext());
    };
    app.addEventListener("hostcontextchanged", onHostContext);
    onHostContext();
    return () => { app.removeEventListener("hostcontextchanged", onHostContext); ro.disconnect(); r.destroy(); };
  }, [lineage, levels]);

  return (
    <div className="trace-view">
      <div className="trace-summary">
        <div className="trace-heading">
          <h2>{paper.title}</h2>
          {hostContext?.availableDisplayModes?.includes(displayMode) && (
            <button type="button" onClick={async () => {
              setDisplayError(false);
              try { await app.requestDisplayMode({ mode: displayMode }); }
              catch { setDisplayError(true); }
            }}>{displayMode === "fullscreen" ? "Expand tree" : "Exit full screen"}</button>
          )}
        </div>
        <p>{lineage.nodes.length === 1 ? "No references available in the citation data." : `${lineage.nodes.length} papers · oldest reference ${lineage.oldestYear}`} <a href={paper.url} target="_blank" rel="noreferrer" onClick={openSource}>Source paper</a></p>
        {displayError && <p role="alert">Couldn’t change the tree size.</p>}
        {sourceError && <p role="alert">Couldn’t open the source. You can copy the link.</p>}
      </div>
      <div className="trace-stage">
        <canvas
          ref={ref}
          role="img"
          aria-label={`Lineage of ${paper.title}`}
        />
      </div>
      <ol className="sr-only">
        {main.map((p) => <li key={p.id}>{p.year} {p.title}{levels?.byId[p.id] !== undefined ? `, your level ${levels.byId[p.id]} of 5${levels.due.includes(p.id) ? ", review due" : ""}${levels.focus === p.id ? ", current focus" : ""}` : ""}</li>)}
      </ol>
      <AnimatePresence>{sel && (
        <Reveal key={sel.id} className="pop-shell"><div className="pop" role="dialog" aria-label={sel.title}>
          <b>{sel.title}</b>
          <span>{sel.year} · {sel.citedBy.toLocaleString()} citations</span>
          <a href={sel.url} target="_blank" rel="noreferrer" onClick={openSource}>Source</a>
          <button className="act" disabled={demo} onClick={() => act(() => teach(call, sel), "Asked the tutor")}>Teach me</button>
          <button className="act" disabled={demo} onClick={() => act(() => saveToPath(call, sel.id, pathId()), "Saved")}>Save</button>
          {sel.id !== lineage.seed && <button className="act" disabled={demo} onClick={() => act(() => call("trace_lineage", { paper: sel.id }))}>Trace this</button>}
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
    {p.view === "trace" ? <>
      {!demo && <PaperSearch call={call} />}
      <TraceView key={p.lineage.seed} lineage={p.lineage} levels={p.levels} query={bridge.query} app={bridge.app} call={call} demo={demo} />
    </> :
      p.view === "path" ? <PathView path={p.path} call={call} demo={demo} /> :
      p.view === "cards" ? <CardsView key={p.lesson.paper.id} lesson={p.lesson} call={call} pathId={pathId()} demo={demo} /> :
      p.view === "roadmap" ? <RoadmapView roadmap={p.roadmap} call={call} demo={demo} /> : <TreeView call={call} demo={demo} />}
  </div>;
}
