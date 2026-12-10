import { useEffect, useRef, useState } from "react";
import { diagramLines, diagramAlt } from "./diagrams";
import { LessonReading, actionError, startLessonVideo } from "./LessonReading";
import type { MicroLesson, Paper, PathItem, Roadmap, StudyPath } from "../../shared/types";

// Tool caller injected by main.tsx (keeps the App instance in one place).
export type Call = (name: string, args: Record<string, unknown>) => Promise<any>;
const newAttempt = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
export const saveToPath = (call: Call, paperId: string, pathId?: string) =>
  call("save_to_path", { paperId, attemptId: newAttempt(), ...(pathId ? { pathId } : {}) });

/** A click is explicit intent to prepare the supported paper video. Read-only opens never submit jobs. */
export async function teachPaper(call: Call, paperId: string) {
  const result = await call("get_micro_lesson", { paperId });
  if (result?.lesson?.reading && result?.lesson?.video?.status === "idle") {
    // The rendered lesson is authoritative if lookup normalized a paper identifier.
    // Submission state must use the same id as the mounted player.
    await startLessonVideo(call, result.lesson.paper.id);
  }
  return result;
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- path: the Socratic tutor's skill map ---------- */
const LEVELS = ["unaware", "heard of it", "can follow along", "can do with help", "can do independently", "can teach it"];
export const bar = (filled: number, cells = 10) => "█".repeat(filled) + "░".repeat(cells - filled);
const pad = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
const isDue = (i: PathItem, now = Date.now()) => !!i.due && Date.parse(i.due) <= now;

export function orderItems(items: PathItem[], now = Date.now()) {
  // Due first, then lowest level (what to work on next), stable otherwise.
  return items.map((i, k) => ({ i, k })).sort((a, b) =>
    (+isDue(b.i, now) - +isDue(a.i, now)) || (a.i.level - b.i.level) || (a.k - b.k)).map((x) => x.i);
}

// Lowest non-done item that isn't already flagged due; falls back to a due one.
export const focusOf = (sorted: PathItem[], target: number, now = Date.now()) =>
  sorted.filter((i) => i.level < target).sort((a, b) => (+isDue(a, now) - +isDue(b, now)) || (a.level - b.level))[0];

export function PathView({ path, call, demo }: { path: StudyPath; call: Call; demo?: boolean }) {
  const items = orderItems(path.items);
  const focus = focusOf(items, path.targetLevel)?.paper.id;
  const prev = useRef(new Map<string, number>());
  const [anim, setAnim] = useState<Record<string, number>>({}); // id → level currently drawn
  const [glow, setGlow] = useState<Set<string>>(new Set());

  useEffect(() => {
    const changed = path.items.filter((i) => prev.current.has(i.paper.id) && prev.current.get(i.paper.id) !== i.level);
    const from = Object.fromEntries(changed.map((i) => [i.paper.id, prev.current.get(i.paper.id)!]));
    path.items.forEach((i) => prev.current.set(i.paper.id, i.level));
    if (!changed.length || reduced()) return;
    // Fill the bar one cell at a time, ≤400 ms total.
    const start = performance.now();
    setGlow(new Set(changed.map((i) => i.paper.id)));
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 400);
      setAnim(Object.fromEntries(changed.map((i) => [i.paper.id, from[i.paper.id] + (i.level - from[i.paper.id]) * k])));
      if (k < 1) raf = requestAnimationFrame(tick);
      else { setAnim({}); setTimeout(() => setGlow(new Set()), 600); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [path]);

  const pct = Math.round(path.overall * 100);
  const rule = "-".repeat(66);
  return (
    <div className="grid">
      <pre aria-hidden="true">
        {pad(`Path: ${path.title}`, 40)} overall: {bar(Math.round(path.overall * 10))} {pct}%{"\n"}{rule}
      </pre>
      {items.map((it) => {
        const lv = anim[it.paper.id] ?? it.level;
        const mark = isDue(it) ? "⟳ due" : it.paper.id === focus ? "<- current focus" : it.level >= 4 ? "* independent" : "";
        return (
          <button key={it.paper.id} className={`row${glow.has(it.paper.id) ? " glow" : ""}`} disabled={demo}
            title={LEVELS[it.level]} onClick={() => call("trace_lineage", { paper: it.paper.id })}>
            <pre aria-hidden="true">
              {pad(it.paper.title, 27)} {String(it.paper.year).padEnd(6)} [{bar(Math.round(lv * 2))}]  {it.level}/5  <span className="mark">{mark}</span>
            </pre>
          </button>
        );
      })}
      <pre aria-hidden="true">{rule}</pre>
      {focus && <QuizMe title={path.items.find((i) => i.paper.id === focus)!.paper.title} demo={demo} />}
      <ul className="sr-only">
        <li>{path.title}: {pct}% overall</li>
        {items.map((it) => <li key={it.paper.id}>{it.paper.title} ({it.paper.year}): level {it.level} of 5, {LEVELS[it.level]}{isDue(it) ? ", review due" : ""}</li>)}
      </ul>
    </div>
  );
}

// "Quiz me" posts a user message; only shown when the host supports ui/message.
export let sendMessage: ((text: string) => Promise<unknown>) | null = null;
export const setSendMessage = (f: typeof sendMessage) => { sendMessage = f; };
function QuizMe({ title, demo }: { title: string; demo?: boolean }) {
  if (!sendMessage) return null;
  return <button className="act" disabled={demo} onClick={() => sendMessage!(`Quiz me on ${title}`).catch(() => {})}>Quiz me</button>;
}

/* ---------- cards: Bruno micro-lessons, reveal on tap ---------- */
const lead = (t: string) => { const m = t.match(/^(Yes|No|-?\d[\d.,]*)\b(.*)$/s); return m ? <><b>{m[1]}</b>{m[2]}</> : t; };
let mounts = 0;

export function CardsView({ lesson, call, pathId, demo }: { lesson: MicroLesson; call: Call; pathId?: string; demo?: boolean }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);   // check answer revealed
  const [plain, setPlain] = useState(false);   // definition: plain English
  const [steps, setSteps] = useState(1);       // steps diagram: lines revealed
  const [attempt, setAttempt] = useState("");
  const [sent, setSent] = useState(false);
  const [saved, setSaved] = useState(false);
  const mount = useRef(++mounts);
  const n = lesson.cards.length, c = lesson.cards[i];
  // Samples must never update learner profiles; anonymous live users may get an auth error.
  const log = (event: "card_open" | "reveal_early" | "check_answer", extra: object = {}) => {
    if (demo) return;
    void call("log_interaction", { attemptId: `${mount.current}:${lesson.paper.id}:${i}:${event}`, paperId: lesson.paper.id, event, ...extra }).catch(() => {});
  };
  useEffect(() => { log("card_open"); setShown(false); setPlain(false); setSteps(1); setAttempt(""); setSent(false); }, [i]);
  const go = (d: number) => setI((v) => Math.max(0, Math.min(n - 1, v + d)));
  const seed = window.openai?.widgetState?.[demo ? "lastDemoSeedTitle" : "lastSeedTitle"] as string | undefined;
  const where = seed && seed !== lesson.paper.title ? `root of "${seed}"` : `"${lesson.paper.title}"`;
  const d = c.diagram;
  const lines = d ? diagramLines(d) : [];

  return (
    <div className={`grid${lesson.reading ? " full-lesson" : ""}`} tabIndex={0} onKeyDown={(e) => { if (e.target instanceof HTMLElement && e.target.closest("textarea,input,video,.lesson-reading")) return; if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}>
      <LessonReading lesson={lesson} call={call} demo={demo} />
      <div className="head">Card {i + 1} of {n} · {where}</div>
      <div className="card" aria-live="polite">
        <span className="badge">{c.kind}</span>
        <h3>{c.title}</h3>
        <p>{c.body}</p>
        {c.plain && (plain ? <p className="plain">{c.plain}</p> : <button className="act" onClick={() => setPlain(true)}>In plain English</button>)}
        {c.math && <pre className="math">{c.math}</pre>}
        {d && <pre className="diagram" aria-label={diagramAlt(d)} role="img">{(d.type === "steps" ? lines.slice(0, steps) : lines).join("\n")}</pre>}
        {d?.type === "steps" && steps < lines.length && <button className="act" onClick={() => setSteps(steps + 1)}>Next step</button>}
        {c.caption && <p className="caption">{c.caption}</p>}
        {c.question && <>
          <p><b>Question {c.question.n}.</b> {c.question.ask}</p>
          {sendMessage && !sent && !shown && <>
            <label className="sr-only" htmlFor="attempt">Your answer</label>
            <textarea id="attempt" rows={2} disabled={demo} value={attempt} onChange={(e) => setAttempt(e.target.value)} placeholder="Your answer first" />
            <button className="act" disabled={demo || !attempt.trim()} onClick={() => {
              sendMessage!(`My answer to Question ${c.question!.n} ("${c.question!.ask}"): ${attempt.trim()}`).catch(() => {});
              log("check_answer"); setSent(true);
            }}>Send answer</button>
          </>}
          {sent && !shown && <p className="caption">Sent. The tutor will check it.</p>}
          {shown ? <p className="ans">{lead(c.question.answer)}</p>
            : <button className="act" onClick={() => { if (!sent) log("reveal_early"); setShown(true); }}>Show answer</button>}
        </>}
      </div>
      <div className="nav">
        <button onClick={() => go(-1)} disabled={i === 0} aria-label="Previous card">←</button>
        {lesson.cards.map((_, k) => <button key={k} className={k === i ? "dot on" : "dot"} onClick={() => setI(k)} aria-label={`Card ${k + 1}`}>•</button>)}
        <button onClick={() => go(1)} disabled={i === n - 1} aria-label="Next card">→</button>
        {i === n - 1 && <>
          <button className="act" disabled={demo || saved} onClick={() => saveToPath(call, lesson.paper.id, pathId).then(() => setSaved(true), () => {})}>{saved ? "Saved" : "Save to path"}</button>
          {sendMessage && <button className="act" disabled={demo} onClick={() => sendMessage!(`Quiz me on ${lesson.paper.title}`).catch(() => {})}>Quiz me</button>}
        </>}
      </div>
      <ol className="sr-only">{lesson.cards.map((c, k) => <li key={k}>{c.kind}: {c.title}. {c.body} {c.plain ?? ""} {c.math ?? ""} {c.diagram ? diagramAlt(c.diagram) : ""} {c.caption ?? ""} {c.question ? `Question ${c.question.n}: ${c.question.ask}` : ""}</li>)}</ol>
    </div>
  );
}

/* ---------- roadmap: stages as tree bands, roots at the bottom ---------- */
const BAND = ["=", "|", "/", "*"]; // roots → trunk → branch → canopy
export function RoadmapView({ roadmap, call, demo }: { roadmap: Roadmap; call: Call; demo?: boolean }) {
  const stages = [...roadmap.stages].reverse(); // last stage on top, like a canopy
  return (
    <div className="grid">
      <div className="head"><b>Goal: {roadmap.goal}</b></div>
      {stages.map((s, k) => {
        const depth = roadmap.stages.length - 1 - k;
        const ch = BAND[Math.min(BAND.length - 1, Math.round(depth * (BAND.length - 1) / Math.max(1, roadmap.stages.length - 1)))];
        return (
          <section key={s.label} className="band">
            <pre aria-hidden="true" className="rule">{ch.repeat(4)} {s.label} {ch.repeat(Math.max(2, 50 - s.label.length))}</pre>
            {s.papers.slice(0, 6).map((p) => <PaperRow key={p.id} p={p} call={call} demo={demo} />)}
          </section>
        );
      })}
    </div>
  );
}

function PaperRow({ p, call, demo }: { p: Paper; call: Call; demo?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const teach = async () => {
    if (demo || busy) return;
    setBusy(true); setError("");
    try { await teachPaper(call, p.id); }
    catch (e) { setError(actionError(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="prow">
      <span className="yr">{p.year}</span> <span className="t">{p.title}</span>
      <button className="act" disabled={demo} onClick={() => call("trace_lineage", { paper: p.id })}>Trace</button>
      <button className="act" disabled={demo || busy} onClick={() => void teach()}>{busy ? "Opening…" : "Teach me"}</button>
      {error && <span role="alert" className="lesson-error">{error}</span>}
    </div>
  );
}

/* ---------- tree: search the snapshot, then trace ---------- */
// ponytail: search + list only; the labeled fullscreen banyan needs a whole-snapshot layout, add after P0 views land.
export function TreeView({ call, demo }: { call: Call; demo?: boolean }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Paper[] | null>(null);
  const [err, setErr] = useState("");
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demo || !q.trim()) return;
    setErr("");
    try { setRes((await call("search_papers", { query: q, limit: 10 }))?.papers ?? []); }
    catch { setErr("Search failed. Try an arXiv id."); }
  };
  return (
    <div className="grid">
      <form onSubmit={search} className="search">
        <label className="sr-only" htmlFor="q">Search papers</label>
        <input id="q" disabled={demo} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a paper or arXiv id" />
        <button className="act" disabled={demo}>Search</button>
      </form>
      {err && <p className="msg" role="alert">{err}</p>}
      {res && !res.length && <p className="msg">No papers found.</p>}
      {res?.map((p) => <PaperRow key={p.id} p={p} call={call} demo={demo} />)}
    </div>
  );
}
