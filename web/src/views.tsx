import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useReducedMotion, useIsPresent, useMotionValue, useTransform } from "motion/react";
import { Reveal, MotionRow } from "./motion";
import { diagramLines, diagramAlt } from "./diagrams";
import { LessonReading, actionError, startLessonVideo } from "./LessonReading";
import type { MicroLesson, Paper, PathItem, Roadmap, StudyPath } from "../../shared/types";

// Tool caller injected by main.tsx (keeps the App instance in one place).
export type Call = (name: string, args: Record<string, unknown>) => Promise<any>;
const newAttempt = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
export const saveToPath = (call: Call, paperId: string, pathId?: string) =>
  call("save_to_path", { paperId, attemptId: newAttempt(), ...(pathId ? { pathId } : {}) });

/** A click is explicit intent to prepare the supported paper video. Read-only opens never submit jobs. */
export async function teachPaper(call: Call, paperId: string, title = paperId) {
  // The curated video pilot is Adam-only. Preserve host-authored lessons for other papers.
  if (paperId !== "W2964121744" && sendMessage) return teach(call, { id: paperId, title });
  const result = await call("get_micro_lesson", { paperId });
  if (result?.lesson?.reading && result?.lesson?.video?.status === "idle") {
    // The rendered lesson is authoritative if lookup normalized a paper identifier.
    // Submission state must use the same id as the mounted player.
    await startLessonVideo(call, result.lesson.paper.id);
  }
  return result;
}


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

function ProgressMeter({ value, percent = false }: { value: number; percent?: boolean }) {
  const reduced = useReducedMotion();
  const progress = useMotionValue(reduced ? value : 0);
  const text = useTransform(progress, n => {
    const clamped = Math.max(0, Math.min(1, n));
    return bar(Math.round(clamped * 10)) + (percent ? ` ${Math.round(clamped * 100)}%` : "");
  });
  useEffect(() => {
    if (reduced) { progress.set(value); return; }
    const playback = animate(progress, value, { duration: 0.45, ease: [0.22, 1, 0.36, 1] });
    return () => playback.stop();
  }, [value, reduced, progress]);
  return <motion.span aria-hidden="true">{text}</motion.span>;
}

export function PathView({ path, call, demo }: { path: StudyPath; call: Call; demo?: boolean }) {
  const reduced = useReducedMotion();
  const items = orderItems(path.items);
  const focus = focusOf(items, path.targetLevel)?.paper.id;
  const prev = useRef(new Map<string, number>());
  const [glow, setGlow] = useState<Set<string>>(new Set());
  const levelsKey = path.items.map(i => `${i.paper.id}:${i.level}`).sort().join("|");

  useEffect(() => {
    const changed = path.items.filter(i => prev.current.has(i.paper.id) && prev.current.get(i.paper.id) !== i.level);
    path.items.forEach(i => prev.current.set(i.paper.id, i.level));
    setGlow(new Set(reduced ? [] : changed.map(i => i.paper.id)));
    const timer = setTimeout(() => setGlow(new Set()), 900);
    return () => clearTimeout(timer);
  }, [levelsKey, reduced]);

  const pct = Math.round(path.overall * 100);
  const rule = "-".repeat(66);
  return (
    <motion.div layoutScroll className="grid">
      <pre aria-hidden="true">
        {pad(`Path: ${path.title}`, 40)} overall: <ProgressMeter value={path.overall} percent />{"\n"}{rule}
      </pre>
      {items.map((it, index) => {
        const mark = isDue(it) ? "⟳ due" : it.paper.id === focus ? "<- current focus" : it.level >= 4 ? "* independent" : "";
        return (
          <motion.button layout="position" initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : 0.24, opacity: { delay: reduced ? 0 : Math.min(index, 4) * 0.035 } }} key={it.paper.id} className={`row${glow.has(it.paper.id) ? " glow" : ""}`} disabled={demo}
            title={LEVELS[it.level]} onClick={() => call("trace_lineage", { paper: it.paper.id })}>
            <pre aria-hidden="true">
              {pad(it.paper.title, 27)} {String(it.paper.year).padEnd(6)} [<ProgressMeter value={it.level / 5} />]  {it.level}/5  <span className="mark">{mark}</span>
            </pre>
          </motion.button>
        );
      })}
      <pre aria-hidden="true">{rule}</pre>
      {focus && <QuizMe title={path.items.find((i) => i.paper.id === focus)!.paper.title} demo={demo} />}
      <ul className="sr-only">
        <li>{path.title}: {pct}% overall</li>
        {items.map((it) => <li key={it.paper.id}>{it.paper.title} ({it.paper.year}): level {it.level} of 5, {LEVELS[it.level]}{isDue(it) ? ", review due" : ""}</li>)}
      </ul>
    </motion.div>
  );
}

// "Quiz me" posts a user message; only shown when the host supports ui/message.
export let sendMessage: ((text: string) => Promise<unknown>) | null = null;
export const setSendMessage = (f: typeof sendMessage) => { sendMessage = f; };
// Cards are written by the chat model (get_micro_lesson brief → show_lesson), so "Teach me" asks the chat.
export const teach = (call: Call, p: { id: string; title: string }) =>
  sendMessage ? sendMessage(`Teach me "${p.title}" (${p.id}) with Banyan cards.`) : call("get_micro_lesson", { paperId: p.id });
function QuizMe({ title, demo }: { title: string; demo?: boolean }) {
  if (!sendMessage) return null;
  return <button className="act" disabled={demo} onClick={() => sendMessage!(`Quiz me on ${title}`).catch(() => {})}>Quiz me</button>;
}

/* ---------- cards: Bruno micro-lessons, reveal on tap ---------- */
const lead = (t: string) => { const m = t.match(/^(Yes|No|-?\d[\d.,]*)\b(.*)$/s); return m ? <><b>{m[1]}</b>{m[2]}</> : t; };
let mounts = 0;
function CardPresence({ children }: { children: ReactNode }) {
  const present = useIsPresent();
  return <div inert={!present} aria-hidden={!present || undefined}>{children}</div>;
}

export function CardsView({ lesson, call, pathId, demo }: { lesson: MicroLesson; call: Call; pathId?: string; demo?: boolean }) {
  const reduced = useReducedMotion();
  const [direction, setDirection] = useState(1);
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
  useEffect(() => { log("card_open"); }, [i]);
  const select = (next: number) => {
    next = Math.max(0, Math.min(n - 1, next));
    if (next === i) return;
    setDirection(next > i ? 1 : -1);
    setShown(false); setPlain(false); setSteps(1); setAttempt(""); setSent(false); setI(next);
  };
  const go = (d: number) => select(i + d);
  const seed = window.openai?.widgetState?.[demo ? "lastDemoSeedTitle" : "lastSeedTitle"] as string | undefined;
  const where = seed && seed !== lesson.paper.title ? `root of "${seed}"` : `"${lesson.paper.title}"`;
  const d = c.diagram;
  const lines = d ? diagramLines(d) : [];

  return (
    <div className={`grid${lesson.reading ? " full-lesson" : ""}`} tabIndex={0} onKeyDown={(e) => { if (e.target instanceof HTMLElement && e.target.closest("textarea,input,video,.lesson-reading")) return; if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}>
      <LessonReading lesson={lesson} call={call} demo={demo} />
      <div className="head">Card {i + 1} of {n} · {where}</div>
      <div className="card-stage" aria-live="polite">
      <AnimatePresence initial={false} mode="popLayout" custom={direction}>
      <motion.div key={i} className="card" custom={direction}
        variants={{ enter: (d: number) => ({ opacity: 0, x: reduced ? 0 : d * 16 }),
          visible: { opacity: 1, x: 0 }, leave: (d: number) => ({ opacity: 0, x: reduced ? 0 : d * -16 }) }}
        initial="enter" animate="visible" exit="leave" transition={{ duration: reduced ? 0 : 0.18 }}>
      <CardPresence>
        <span className="badge">{c.kind}</span>
        <h3>{c.title}</h3>
        <p>{c.body}</p>
        {c.plain && <>{!plain && <button className="act" onClick={() => setPlain(true)}>In plain English</button>}
          <AnimatePresence>{plain && <Reveal key="plain"><p className="plain">{c.plain}</p></Reveal>}</AnimatePresence></>}
        {c.math && <pre className="math">{c.math}</pre>}
        {d && <pre className="diagram" aria-label={diagramAlt(d)} role="img">{d.type === "steps" ? lines.slice(0, steps).map((line, index) =>
          <motion.span className="diagram-step" key={index} initial={{ opacity: reduced ? 1 : 0, y: reduced ? 0 : 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.2 }}>{line}</motion.span>) : lines.join("\n")}</pre>}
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
          {!shown && <button className="act" onClick={() => { if (!sent) log("reveal_early"); setShown(true); }}>Show answer</button>}
          <AnimatePresence>{shown && <Reveal key="answer"><p className="ans">{lead(c.question.answer)}</p></Reveal>}</AnimatePresence>
        </>}
      </CardPresence></motion.div>
      </AnimatePresence></div>
      <div className="nav">
        <button onClick={() => go(-1)} disabled={i === 0} aria-label="Previous card">←</button>
        {lesson.cards.map((_, k) => <button key={k} className={k === i ? "dot on" : "dot"} onClick={() => select(k)} aria-current={k === i ? "step" : undefined} aria-label={`Card ${k + 1}`}>•</button>)}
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
  const reduced = useReducedMotion();
  const stages = [...roadmap.stages].reverse(); // last stage on top, like a canopy
  return (
    <div className="grid">
      <div className="head"><b>Goal: {roadmap.goal}</b></div>
      {stages.map((s, k) => {
        const depth = roadmap.stages.length - 1 - k;
        const ch = BAND[Math.min(BAND.length - 1, Math.round(depth * (BAND.length - 1) / Math.max(1, roadmap.stages.length - 1)))];
        return (
          <motion.section layout="position" key={s.label} className="band" initial={{ opacity: 0, y: reduced ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.22, delay: reduced ? 0 : Math.min(k, 4) * 0.04 }}>
            <pre aria-hidden="true" className="rule">{ch.repeat(4)} {s.label} {ch.repeat(Math.max(2, 50 - s.label.length))}</pre>
            {s.papers.slice(0, 6).map((p, index) => <MotionRow key={p.id} index={index}><PaperRow p={p} call={call} demo={demo} /></MotionRow>)}
          </motion.section>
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
    try { await teachPaper(call, p.id, p.title); }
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
  const [pending, setPending] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (demo || !q.trim()) return;
    const id = ++request.current;
    setErr(""); setPending(true);
    try {
      const data = await call("search_papers", { query: q.trim(), limit: 10 });
      if (id === request.current) setRes(data?.papers ?? []);
    } catch {
      if (id === request.current) setErr("Search failed. Try an arXiv id.");
    } finally {
      if (id === request.current) setPending(false);
    }
  };
  return (
    <motion.div layoutScroll className="grid">
      <form onSubmit={search} className="search" aria-busy={pending}>
        <label className="sr-only" htmlFor="q">Search papers</label>
        <input id="q" disabled={demo} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={e => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void search(); }
        }} placeholder="Search a paper or arXiv id" />
        <button className="act" disabled={demo} type="button" onClick={() => void search()}>Search</button>
      </form>
      <div className="search-feedback">
        <AnimatePresence initial={false}>{pending && <Reveal key="pending"><p className="msg" role="status">Searching…</p></Reveal>}</AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {err && <Reveal key="error"><p className="msg" role="alert">{err}</p></Reveal>}
        {!pending && res && !res.length && <Reveal key="empty"><p className="msg">No papers found.</p></Reveal>}
      </AnimatePresence>
      <div className="paper-results">
        <AnimatePresence mode="popLayout">
          {res?.map((p, index) => <MotionRow key={p.id} index={index}><PaperRow p={p} call={call} demo={demo} /></MotionRow>)}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
