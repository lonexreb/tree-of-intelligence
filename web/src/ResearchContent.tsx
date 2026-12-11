import { useEffect, useRef, useState } from "react";
import type { App } from "@modelcontextprotocol/ext-apps";
import type { DemoMetadata, Lineage, Paper, TraceLevels, WidgetPayload } from "../../shared/types";
import { BanyanAscii, toTraceModel } from "./ascii/BanyanAscii";
import { CardsView, PathView, RoadmapView, TreeView, saveToPath, teachPaper, type Call } from "./views";
import { actionError } from "./LessonReading";
import type { WorkspaceBridge } from "./bridge";
declare global {
  interface Window { openai?: { widgetState?: any; setWidgetState?: (s: any) => void } }
}
const pathId = () => window.openai?.widgetState?.pathId as string | undefined;
function TraceView({ lineage, levels, query, fresh, app, call, demo }: { lineage: Lineage; levels?: TraceLevels; query?: string; fresh: boolean; app: App; call: Call; demo?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<BanyanAscii | null>(null);
  const paperList = useRef<HTMLOListElement>(null);
  const [sel, setSel] = useState<Paper | null>(() => lineage.nodes.find(p => p.id === lineage.seed) ?? null);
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
  const mainIds = new Set(lineage.mainLine);
  const listed = [...main, ...lineage.nodes.filter(p => !mainIds.has(p.id))];
  const select = (p: Paper) => {
    setSel(p); setNote("");
    renderer.current?.select(p.id);
    app.updateModelContext({
      content: [{ type: "text", text: `User is viewing: ${p.title} (${p.year})` }],
      structuredContent: { paperId: p.id },
    } as any).catch(() => {});
  };

  useEffect(() => {
    const list = paperList.current;
    const row = list?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!list || !row) return;
    const bounds = list.getBoundingClientRect(), item = row.getBoundingClientRect();
    // Scroll only the paper list, never move the host conversation or hide the tree.
    if (item.top < bounds.top) list.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
  }, [sel]);

  useEffect(() => {
    const canvas = ref.current!;
    const r = new BanyanAscii(canvas, {
      mode: app.getHostContext()?.displayMode === "fullscreen" ? "fullscreen" : "inline",
      seed: 7,
      onSelect: (n: any) => {
        const p: Paper = n.paper ?? byId.get(n.id);
        if (p) select(p);
      },
    }) as BanyanAscii & { opts: { mode: string } };
    renderer.current = r;
    setSel(byId.get(lineage.seed) ?? null); setNote("");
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
    return () => { app.removeEventListener("hostcontextchanged", onHostContext); ro.disconnect(); r.destroy(); renderer.current = null; };
  }, [lineage, levels]);

  const oldest = main[main.length - 1];
  const selectedEdges = lineage.edges.filter(edge => edge.from === sel?.id).sort((a, b) => b.weight - a.weight);
  const evidence = lineage.evidenceSummary?.find(item => item.paperId === sel?.id);
  return (
    <div className="trace-view">
      {sel && <section className="trace-selection" aria-label="Selected paper">
        <div className="trace-selection-title"><span className="badge">Selected paper</span><h2>{sel.title}</h2></div>
        <span>{sel.year} · {sel.citedBy.toLocaleString()} citations across papers</span>
        <div className="trace-actions">
          <a href={sel.url} target="_blank" rel="noreferrer">Source</a>
          <button className="act" disabled={demo || busy} onClick={() => void act(() => teachPaper(call, sel.id, sel.title))}>Teach me</button>
          <button className="act" disabled={demo || busy} onClick={() => void act(() => saveToPath(call, sel.id, pathId()), "Saved")}>Save</button>
          {sel.id !== lineage.seed && <button className="act" disabled={demo || busy} onClick={() => void act(() => call("trace_lineage", { paper: sel.id }))}>Trace this</button>}
        </div>
        {note && <span role="status">{note}</span>}
      </section>}
      {lineage.rankingBasis === "in-paper-occurrences" && <section className="trace-evidence" aria-label="Citation evidence">
        <h2>References cited within {sel?.title}</h2>
        {evidence && <p>{evidence.matchedReferences} references matched to the current corpus; {evidence.excludedReferences} unmatched or undated references excluded{evidence.excludedMaxCount ? ` (up to ${evidence.excludedMaxCount} mentions)` : ""}. <a href={evidence.sourceUrl} target="_blank" rel="noreferrer">Full text · {evidence.sourceVersion}</a></p>}
        {selectedEdges.length ? <ol>{selectedEdges.map(edge => <li key={edge.to}>
          <button className="act" onClick={() => select(byId.get(edge.to)!)}>{byId.get(edge.to)?.title}</button>
          <span>{edge.occurrences} mentions · {Math.round(edge.weight * 100)}%{edge.tied ? " · tied count" : ""}</span>
          {edge.evidence && <a href={`${edge.evidence.sourceUrl}#${edge.evidence.locators[0]?.split("::")[0] ?? ""}`} target="_blank" rel="noreferrer">Citation location</a>}
        </li>)}</ol> : <p>{evidence ? "No outgoing references displayed at this stop." : "No verified within-paper counts loaded for this paper. The trace does not infer its roots."}</p>}
      </section>}
      <canvas
        ref={ref}
        role="img"
        aria-label={`Lineage of ${byId.get(lineage.seed)?.title}, traced back to ${oldest?.year}.`}
      />
      <p className="trace-status">{({ "no-references": "Available references end here.", "year-floor": "Reached the trace’s year boundary.", "max-depth": "Depth limit reached; this is a partial trace.", "max-nodes": "Paper limit reached; this is a partial trace.", "missing-evidence": "Within-paper citation evidence ends here; this is a partial trace.", "partial-evidence": "Citation extraction is incomplete or ambiguous; tracing stopped.", "cycle": "The strongest reference would revisit a paper; tracing stopped.", "out-of-corpus": "A corpus or identity gap prevents choosing the strongest dated reference; tracing stopped." })[lineage.stoppedBecause]} Main path reaches {oldest?.year}.</p>
      <p className="trace-status">{lineage.rankingBasis === "in-paper-occurrences" ? "Ranked by mentions within each citing paper, among references matched to the current corpus. Ties use year, then paper ID. Target boundary: 1760; actual coverage is shown above." : "References in this view use total citations across papers, not counts of mentions within each paper."}</p>
      <h2 className="trace-list-title">Papers in this trace <span>· {listed.length}</span></h2>
      <ol ref={paperList} className="trace-papers" aria-label="Papers in this trace">
        {listed.map((p) => <li key={p.id}><button type="button" aria-pressed={sel?.id === p.id} onClick={() => select(p)}>
          <span className="yr">{p.year}</span><span className="trace-paper-title">{p.title}</span>
          <span className="trace-paper-kind">{p.id === lineage.seed ? "Focus paper" : mainIds.has(p.id) ? "Main path" : "Reference"}</span>
          {levels?.byId[p.id] !== undefined && <span className="trace-paper-progress">Level {levels.byId[p.id]}/5{levels.due.includes(p.id) ? " · review due" : ""}{levels.focus === p.id ? " · current focus" : ""}</span>}
        </button></li>)}
      </ol>
    </div>
  );
}

/** Main's research view router, connected to the plugin's single App instance. */
export function ResearchContent({ payload: p, bridge }: { payload: WidgetPayload & { demo?: DemoMetadata }; bridge: WorkspaceBridge }) {
  const demo = !!p.demo;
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
