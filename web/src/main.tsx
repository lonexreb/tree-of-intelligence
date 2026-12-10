import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@modelcontextprotocol/ext-apps";
import type { Lineage, Paper, WidgetPayload } from "../../shared/types";
import { BanyanAscii, toTraceModel } from "./ascii/BanyanAscii";
import demo from "../fixtures/trace_attention.json";

declare global {
  interface Window { openai?: { widgetState?: any; setWidgetState?: (s: any) => void } }
}

type State =
  | { kind: "waiting" }
  | { kind: "error"; message: string }
  | { kind: "payload"; payload: WidgetPayload; query?: string; fresh: boolean };

const app = new App({ name: "Banyan Tree", version: "0.1.0" });
// ponytail: standard app.updateModelContext instead of @openai/mcp-extensions (saved 320 KB); add it back for deep links (P2).

let setState: (s: State) => void = () => {};
let pending: State = { kind: "waiting" };
const emit = (s: State) => { pending = s; setState(s); };
let lastQuery: string | undefined;
const isFullscreen = () => app.getHostContext()?.displayMode === "fullscreen";

// Handlers must be registered before connect().
app.ontoolinput = (p) => { lastQuery = (p.arguments as any)?.paper; };
app.ontoolresult = (r) => {
  if (r.isError) {
    const text = (r.content ?? []).map((c: any) => c.text).filter(Boolean).join(" ");
    return emit({ kind: "error", message: text || "Something went wrong. Try the arXiv id." });
  }
  emit({ kind: "payload", payload: r.structuredContent as WidgetPayload, query: lastQuery, fresh: true });
};

if (window.parent === window) {
  // Opened directly (local preview): replay the fixture.
  emit({ kind: "payload", payload: demo as unknown as WidgetPayload, fresh: true });
} else {
  app.connect().catch((e) => console.error("[banyan] connect failed", e));
}

function TraceView({ lineage, query, fresh }: { lineage: Lineage; query?: string; fresh: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [sel, setSel] = useState<Paper | null>(null);
  const byId = new Map(lineage.nodes.map((p) => [p.id, p]));
  const main = lineage.mainLine.map((id) => byId.get(id)).filter(Boolean) as Paper[];

  useEffect(() => {
    const canvas = ref.current!;
    const r = new BanyanAscii(canvas, {
      mode: isFullscreen() ? "fullscreen" : "inline",
      seed: 7,
      onSelect: (n: any) => {
        const p: Paper = n.paper ?? byId.get(n.id);
        setSel(p);
        app.updateModelContext({
          content: [{ type: "text", text: `User is viewing: ${p.title} (${p.year})` }],
          structuredContent: { paperId: p.id },
        } as any).catch(() => {});
      },
    });
    const model = toTraceModel(lineage, query);
    // Animate only on a new result; remounts and restores show the final state.
    const seen = window.openai?.widgetState?.lastAnimatedSeed === lineage.seed;
    if (fresh && !seen) {
      r.play(model);
      window.openai?.setWidgetState?.({ ...(window.openai.widgetState ?? {}), lastAnimatedSeed: lineage.seed });
    } else r.showFinal(model);

    const ro = new ResizeObserver(() => r.resize());
    ro.observe(canvas.parentElement!);
    app.onhostcontextchanged = () => {
      const mode = isFullscreen() ? "fullscreen" : "inline";
      if (r.opts.mode !== mode) { r.opts.mode = mode; r.resize(); r.showFinal(model); }
    };
    return () => { ro.disconnect(); r.destroy(); };
  }, [lineage]);

  const oldest = main[main.length - 1];
  return (
    <div style={{ position: "relative" }}>
      <canvas
        ref={ref}
        role="img"
        aria-label={`Lineage of ${byId.get(lineage.seed)?.title}, traced back to ${oldest?.year}.`}
      />
      <ol className="sr-only">
        {main.map((p) => <li key={p.id}>{p.year} {p.title}</li>)}
      </ol>
      {sel && (
        <div className="pop" role="dialog" aria-label={sel.title}>
          <b>{sel.title}</b>
          <span>{sel.year} · {sel.citedBy.toLocaleString()} citations</span>
          <a href={sel.url} target="_blank" rel="noreferrer">Source</a>
          <button onClick={() => setSel(null)} aria-label="Close">×</button>
        </div>
      )}
    </div>
  );
}

function Root() {
  const [s, set] = useState<State>(pending);
  useEffect(() => { setState = set; set(pending); }, []);
  if (s.kind === "waiting") return <p className="msg">Tracing roots…</p>;
  if (s.kind === "error") return <p className="msg" role="alert">{s.message}</p>;
  const p = s.payload;
  if (p.view === "trace") return <TraceView lineage={p.lineage} query={s.query} fresh={s.fresh} />;
  return <p className="msg">The {p.view} view is coming soon.</p>;
}

createRoot(document.getElementById("root")!).render(<Root />);
