import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import type { PanelPayload, Paper } from "../../shared/types";
import { DEMO_VIEW_LABELS, type DemoView } from "../../shared/demo";

export const LAYOUTS = ["compact", "studio", "focus"] as const;
export type WorkbenchLayout = typeof LAYOUTS[number];
export const initialLayout = (): WorkbenchLayout => {
  const candidate = document.documentElement.dataset.workbench;
  return LAYOUTS.includes(candidate as WorkbenchLayout) ? candidate as WorkbenchLayout : "compact";
};
const views: { view: DemoView; label: string; glyph: string }[] = [
  { view: "trace", label: "Trace", glyph: "├─" },
  { view: "cards", label: "Cards", glyph: "[ ]" },
  { view: "roadmap", label: "Roadmap", glyph: "↳" },
  { view: "path", label: "Path", glyph: "▥" },
];
export function workspaceContext(payload: PanelPayload | null) {
  let title = "Your research workspace", meta = "Choose a view or search for a paper";
  let paper: Paper | undefined;
  const facts: [string, string][] = [];
  if (payload?.view === "trace") {
    paper = payload.lineage.nodes.find(p => p.id === payload.lineage.seed);
    title = paper?.title ?? "Paper lineage";
    meta = `${payload.lineage.nodes.length} papers / ${payload.lineage.oldestYear}–${Math.max(payload.lineage.oldestYear, ...payload.lineage.nodes.map(node => node.year))}`;
    facts.push(["Papers", String(payload.lineage.nodes.length)], ["References", String(payload.lineage.edges.length)]);
  } else if (payload?.view === "cards") {
    paper = payload.lesson.paper; title = paper.title; meta = `${paper.year} / ${payload.lesson.cards.length} learning cards`;
    facts.push(["Cards", String(payload.lesson.cards.length)]);
    if (payload.lesson.reading) {
      meta = `${paper.year} / ${payload.lesson.reading.chapters.length} reading chapters / English`;
      facts.push(["Reading chapters", String(payload.lesson.reading.chapters.length)], ["Language", "English"]);
    }
  } else if (payload?.view === "roadmap") {
    title = payload.roadmap.goal; meta = `${payload.roadmap.stages.length} stages / roots to canopy`;
    facts.push(["Stages", String(payload.roadmap.stages.length)]);
  } else if (payload?.view === "path") {
    title = payload.path.title; meta = `${payload.path.items.length} papers / ${Math.round(payload.path.overall * 100)}% progress`;
    facts.push(["Goal", payload.path.goal], ["Target", `Level ${payload.path.targetLevel}`]);
  } else if (payload?.view === "tree") {
    title = "Find a starting point"; meta = "Search by title, paper ID or arXiv ID";
  }
  if (paper) facts.push(["Year", String(paper.year)], ["Citations", paper.citedBy.toLocaleString()], ["Paper ID", paper.arxivId ?? paper.id]);
  return { title, meta, facts, paper };
}

type Context = ReturnType<typeof workspaceContext>;
function Details({ context, close, autoFocus, layout }: { context: Context; close: () => void; autoFocus: boolean; layout: WorkbenchLayout }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const present = useIsPresent();
  const reduced = useReducedMotion();
  useEffect(() => { if (autoFocus) closeButton.current?.focus(); }, []);
  return <motion.aside className="wb-inspector" id="workspace-details" aria-label="Workspace details" inert={!present} aria-hidden={!present || undefined}
    initial={{ opacity: 0, x: reduced || layout === "focus" ? 0 : 12, y: reduced || layout !== "focus" ? 0 : 12 }}
    animate={{ opacity: 1, x: 0, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
    <div className="wb-inspector-heading"><h2>Context</h2><button ref={closeButton} className="wb-inspector-close" aria-label="Close details" onClick={close}>×</button></div>
    <p className="wb-inspector-title">{context.title}</p>
    <dl className="wb-facts">{context.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {context.paper && <a className="wb-source" href={context.paper.url} target="_blank" rel="noreferrer">Read source ↗</a>}
    <p className="wb-inspector-note">Trace connections. Read one idea at a time. Build your path.</p>
  </motion.aside>;
}

export function Workbench({ layout, changeLayout, context, activeView, status, busy, canNavigate, navigate,
  refresh, sampleLabel, leaveSample, search, detailsOpen, setDetailsOpen, children }: {
  layout: WorkbenchLayout; changeLayout: (layout: WorkbenchLayout) => void; context: Context;
  activeView?: string; status: string; busy: boolean; canNavigate: boolean; navigate: (view: DemoView) => void;
  refresh: () => void; sampleLabel?: string; leaveSample?: () => void; search: ReactNode;
  detailsOpen: boolean; setDetailsOpen: (open: boolean) => void; children: ReactNode;
}) {
  const detailsToggle = useRef<HTMLButtonElement>(null);
  const focusDetails = useRef(false);
  const closeDetails = () => { setDetailsOpen(false); detailsToggle.current?.focus(); };
  useEffect(() => {
    if (!detailsOpen) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); closeDetails(); } };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [detailsOpen]);
  return <main className={`workbench wb-${layout}${detailsOpen ? " has-inspector" : ""}`} data-layout={layout} data-view={activeView ?? "empty"}>
    <header className="wb-command">
      <div className="wb-brand"><span className="wb-mark" aria-hidden="true">╱╲<br/>┴</span><span>Banyan<span className="wb-brand-sub">research</span></span></div>
      {search}
      <div className="wb-utilities">
        <label className="wb-layout"><span className="sr-only">Workspace layout</span><select value={layout} onChange={e => changeLayout(e.target.value as WorkbenchLayout)}>
          <option value="compact">Compact</option><option value="studio">Studio</option><option value="focus">Focus</option>
        </select></label>
        <button ref={detailsToggle} className="wb-icon" aria-label="Workspace details" aria-controls="workspace-details" aria-expanded={detailsOpen} onClick={() => { focusDetails.current = true; detailsOpen ? closeDetails() : setDetailsOpen(true); }}>[i]</button>
        <button className="wb-icon" onClick={refresh} disabled={busy || status !== "Connected"} aria-label="Refresh workspace">{busy ? "…" : "↻"}</button>
      </div>
    </header>
    <nav className="wb-nav" aria-label={canNavigate ? "Demo views" : "Research views"}>
      {views.map(({view,label,glyph}) => <button key={view} aria-label={DEMO_VIEW_LABELS[view]} aria-pressed={activeView === view}
        disabled={busy || status !== "Connected" || !canNavigate} title={canNavigate ? `Open ${label} sample` : "Open another research view from the conversation"}
        onClick={() => navigate(view)}><span className="wb-nav-glyph" aria-hidden="true">{glyph}</span><span className="wb-nav-label">{label}</span></button>)}
    </nav>
    <section className="wb-context">
      <div className="wb-crumb">workspace / {activeView === "tree" ? "search" : activeView ?? "start"}</div>
      <h1>{context.title}</h1><div className="wb-meta">{context.meta}</div>
      {sampleLabel && <p className="demo-label">{sampleLabel}{leaveSample && <button className="wb-live" onClick={leaveSample} disabled={busy || status !== "Connected"}>Use live search</button>}</p>}
    </section>
    <section className="wb-stage" aria-label="Research workspace">{children}</section>
    <AnimatePresence initial={false}>{detailsOpen && <Details key="details" context={context} close={closeDetails} autoFocus={focusDetails.current} layout={layout} />}</AnimatePresence>
    <footer className="wb-statusbar"><span className="wb-connection"><span className={status === "Connected" ? "dot connected" : "dot"} aria-hidden="true"/><span role="status">{status}</span></span>
      <span className="wb-shortcut">{sampleLabel ? "sample workspace" : "research workspace"}</span></footer>
  </main>;
}
