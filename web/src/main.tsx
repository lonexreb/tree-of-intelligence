import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { PanelPayload, Paper } from "../../shared/types.ts";
import { createBridge, type WorkspaceBridge } from "./bridge";
import { Content } from "./Content";
import { AnimatePresence, MotionConfig } from "motion/react";
import { Reveal, ViewFrame, MotionRow } from "./motion";
import type { DemoView } from "../../shared/demo.ts";
import { PaperRow, setSendMessage } from "./views";
import { Workbench, initialLayout, workspaceContext, type WorkbenchLayout } from "./Workbench";

function Workspace() {
  const [payload, setPayload] = useState<PanelPayload | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [layout, setLayout] = useState(initialLayout);
  const [detailsOpen, setDetailsOpen] = useState(() => initialLayout() === "studio" && window.innerWidth >= 1100);
  const [, setHostReady] = useState(false);
  const [query, setQuery] = useState("");
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchPending, setSearchPending] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [results, setResults] = useState<Paper[]>([]);
  const [searchedQuery, setSearchedQuery] = useState("");
  const searchRequest = useRef(0);
  const bridge = useRef<WorkspaceBridge | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const focusLiveSearch = useRef(false);
  useEffect(() => {
    let mounted = true;
    const connection = createBridge(p => {
      if (!mounted) return;
      searchRequest.current++;
      setSearchVisible(false); setSearchPending(false); setPayload(p);
    }, s => { if (mounted) setStatus(s); });
    bridge.current = connection;
    void connection.connect().then(() => {
      if (!mounted) return;
      const app = connection.app;
      setSendMessage(app.getHostCapabilities()?.message ? text => app.sendMessage({ role: "user", content: [{ type: "text", text }] }) : null);
      setHostReady(true);
    }).catch(e => { if (mounted) { setStatus("Not connected"); setError(e.message); } });
    return () => { mounted = false; searchRequest.current++; setSendMessage(null); void connection.close(); };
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
  useEffect(() => {
    if (focusLiveSearch.current && !demo && !busy && status === "Connected") {
      focusLiveSearch.current = false; searchInput.current?.focus();
    }
  }, [demo, busy, status]);
  const search = async () => {
    const text = query.trim();
    if (!text || demo || status !== "Connected") return;
    const request = ++searchRequest.current;
    setSearchVisible(true); setSearchPending(true); setSearchError(""); setResults([]); setSearchedQuery(text);
    try {
      const data = await bridge.current!.call("search_papers", { query: text, limit: 10 });
      if (request === searchRequest.current) setResults((data as {papers?: Paper[]} | undefined)?.papers ?? []);
    } catch (e) {
      if (request === searchRequest.current) setSearchError((e as Error).message || "Search failed. Try an arXiv ID.");
    } finally { if (request === searchRequest.current) setSearchPending(false); }
  };
  const leaveSample = async () => {
    focusLiveSearch.current = true;
    setBusy(true); setError("");
    try { await bridge.current?.call("get_workspace", {}); }
    catch (e) { focusLiveSearch.current = false; setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const context = workspaceContext(payload);
  const changeLayout = (next: WorkbenchLayout) => { setLayout(next); setDetailsOpen(next === "studio" && window.innerWidth >= 1100); };
  return <Workbench layout={layout} changeLayout={changeLayout} context={context} activeView={searchVisible ? "tree" : payload?.view}
    status={status} busy={busy} canNavigate={!!payload && (payload.view === "empty" || !!demo || document.documentElement.dataset.preview === "true")}
    navigate={view => void openDemo(view)} refresh={() => void refresh()} sampleLabel={demo?.label ?? (document.documentElement.dataset.fixture ? "Sample preview · not live research data" : undefined)}
    leaveSample={demo ? () => void leaveSample() : undefined} detailsOpen={detailsOpen} setDetailsOpen={setDetailsOpen}
    search={<form className="wb-search" role="search" aria-busy={searchPending} onSubmit={e => {e.preventDefault(); void search();}}>
      <span className="wb-prompt" aria-hidden="true">&gt;_</span><label className="sr-only" htmlFor="workspace-search">Search papers</label>
      <input ref={searchInput} id="workspace-search" value={query} disabled={!!demo || status !== "Connected"} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void search(); } }} title={demo ? "Search is disabled for sample data. Click Use live search to enable it." : undefined}
        placeholder={demo ? "Sample mode · use live search" : "Paper title or arXiv ID"} />
      <button type="button" aria-label="Search" disabled={!!demo || status !== "Connected"} onClick={() => void search()}>↵</button>
    </form>}>
    <AnimatePresence initial={false}>{error && <Reveal key="error"><p className="error" role="alert">{error}</p></Reveal>}</AnimatePresence>
    <div className="wb-underlay" hidden={searchVisible}>
      <AnimatePresence initial={false} mode="wait"><ViewFrame key={payload?.view ?? "loading"}>
        {payload && bridge.current ? <Content payload={payload} bridge={bridge.current} /> : <section className="content-slot"><p className="waiting">Connecting your workspace…</p></section>}
      </ViewFrame></AnimatePresence>
    </div>
    <div className={`wb-search-layer${searchVisible ? " research-content" : ""}`} hidden={!searchVisible}>
      <div className="search-results-heading"><button className="act" onClick={() => {searchRequest.current++; setSearchPending(false); setSearchVisible(false); searchInput.current?.focus();}}>Back to research</button>
        <span>Results for “{searchedQuery}”</span></div>
      <div className={searchVisible ? "grid" : undefined}>
        {searchPending && <p className="msg" role="status">Searching…</p>}
        {searchError && <p className="msg" role="alert">{searchError}</p>}
        {!searchPending && !searchError && !results.length && <p className="msg">No papers found. Try a title or arXiv ID.</p>}
        <div className="paper-results"><AnimatePresence mode="popLayout">{results.map((paper,index) => <MotionRow key={paper.id} index={index}>
          <PaperRow p={paper} call={(name,args) => bridge.current!.call(name,args)} />
        </MotionRow>)}</AnimatePresence></div>
      </div>
    </div>
  </Workbench>;
}
createRoot(document.getElementById("root")!).render(<MotionConfig reducedMotion="user"><Workspace /></MotionConfig>);
