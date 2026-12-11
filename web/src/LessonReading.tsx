import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LessonVideo, MicroLesson, PaperReading, ReadingChapter } from "../../shared/types";
import type { Call } from "./views";
import { diagramAlt, diagramLines } from "./diagrams";
import { parseLessonVideo } from "./payload";
import { adamStep, bowlLoss, type AdamState, type AdamStep } from "../../shared/adam_math";

export const actionError = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please try again.";
const pending = (video?: LessonVideo) => video?.status === "queued" || video?.status === "processing";
const noSubmission = { busy:false, error:"" };
const submissions = new Map<string, { busy:boolean; error:string }>();
const submissionListeners = new Set<() => void>();
const subscribe = (listener: () => void) => { submissionListeners.add(listener); return () => { submissionListeners.delete(listener); }; };
const publishSubmission = (paperId: string, state: typeof noSubmission) => {
  submissions.set(paperId,state);
  for (const listener of submissionListeners) listener();
};

/** Retain the click's loading/error state across the trace -> cards transition. */
export async function startLessonVideo(call: Call, paperId: string) {
  if (submissions.get(paperId)?.busy) return;
  publishSubmission(paperId,{busy:true,error:""});
  try {
    await call("start_lesson_video",{paperId});
    publishSubmission(paperId,noSubmission);
  } catch (error) {
    publishSubmission(paperId,{busy:false,error:actionError(error)});
  }
}

/** Read-only status polling never starts or retries a paid generation. */
function VideoLesson({ lesson, call, demo }: { lesson: MicroLesson; call: Call; demo?: boolean }) {
  const [video, setVideo] = useState(lesson.video);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const submission = useSyncExternalStore(subscribe, () => submissions.get(lesson.paper.id) ?? noSubmission);
  const caller = useRef(call);
  caller.current = call;
  const identity = `${lesson.paper.id}:${lesson.reading?.revision}`;
  const current = useRef(identity);
  current.current = identity;

  useEffect(() => {
    setVideo(lesson.video); setError(""); setPaused(false); setPlaybackFailed(false);
  }, [lesson.video, identity]);

  const refresh = async () => {
    const started = identity;
    setBusy(true); setError("");
    try {
      const result = await caller.current("get_lesson_video", { paperId: lesson.paper.id });
      const next = parseLessonVideo(result?.video);
      if (next.revision !== lesson.reading?.revision) throw new Error("The video and reading versions do not match. Open Teach me again.");
      if (current.current === started) { setVideo(next); setPaused(false); setPlaybackFailed(false); }
    } catch (e) {
      if (current.current === started) { setError(actionError(e)); setPaused(true); }
    } finally { if (current.current === started) setBusy(false); }
  };

  useEffect(() => {
    if (demo || !pending(video) || paused || busy) return;
    const timer = setTimeout(() => { void refresh(); }, 10000);
    return () => clearTimeout(timer);
  }, [video, paused, busy, identity, demo]);

  if (!video) return null;
  const start = async () => {
    if (demo || busy || submission.busy || video.status !== "idle") return;
    await startLessonVideo(caller.current,lesson.paper.id);
  };
  return <section className="lesson-video" aria-label="Paper video lesson">
    <div className="lesson-kicker">VIDEO LESSON · English narration</div>
    <h3>See the idea, then go deeper</h3>
    {!demo && video.status === "ready" && video.url && <video
      key={video.url} controls playsInline preload="metadata" aria-label={`${lesson.paper.title} video lesson`}
      src={video.url} onError={() => setPlaybackFailed(true)}
    >This browser cannot play the video. Use the link below.</video>}
    <p className="video-state" role="status">{demo ? "Demo mode: video generation and status checks are disabled." : submission.busy ? "Submitting the video job…" : video.message}</p>
    {playbackFailed && <p role="alert" className="lesson-error">The video cannot play in this panel right now. Open the video link below.</p>}
    {error && <p role="alert" className="lesson-error">{error}</p>}
    {!demo && submission.error && <p role="alert" className="lesson-error">{submission.error}</p>}
    <div className="lesson-actions">
      {video.status === "idle" && <button className="act" disabled={demo || busy || submission.busy} onClick={() => void start()}>{submission.busy ? "Submitting…" : "Generate video lesson"}</button>}
      {(pending(video) || video.status === "unknown" || video.status === "failed" || paused || playbackFailed) && <button className="act" disabled={demo || busy} onClick={() => void refresh()}>{busy ? "Checking…" : "Check video status"}</button>}
      {!demo && (video.pageUrl || video.url) && <a href={video.pageUrl ?? video.url} target="_blank" rel="noreferrer">Open video ↗</a>}
    </div>
    {pending(video) && !paused && <p className="caption">The player will appear when generation finishes. Reopening reuses the same job.</p>}
  </section>;
}

const kindLabel: Record<ReadingChapter["kind"], string> = {
  paper: "Paper reading", "worked-example": "Original worked example · not a paper experiment", "critical-reading": "Critical reading",
};

const initialAdam: AdamState = {t:0,theta:2,m:0,v:0};
const number = (value: number) => Math.abs(value) > 0 && Math.abs(value) < 0.0001 ? value.toExponential(3) : value.toFixed(4);

/** An original deterministic example, not a reconstruction of the paper's experiments. */
function AdamSimulation() {
  const [alpha, setAlpha] = useState(0.1);
  const [history, setHistory] = useState<AdamStep[]>([]);
  const state = history.at(-1) ?? initialAdam;
  const last = history.at(-1);
  const x = (theta: number) => 42 + (theta + 2.5) / 5 * 536;
  const y = (loss: number) => 216 - loss / 3.125 * 182;
  const curve = Array.from({length:101},(_,i) => {
    const theta = -2.5 + i / 20;
    return `${i ? "L" : "M"}${x(theta).toFixed(2)},${y(bowlLoss(theta)).toFixed(2)}`;
  }).join(" ");
  const next = () => setHistory(previous => {
    if (previous.length >= 40) return previous;
    const current = previous.at(-1) ?? initialAdam;
    // For f(theta)=theta²/2, the derivative at the current parameter is theta.
    return [...previous,adamStep(current,current.theta,{alpha})];
  });
  return <section className="adam-lab" aria-label="Adam one-dimensional lab">
    <div className="lesson-kicker">TRY IT · Original worked example</div>
    <h3>Where will Adam move next on this bowl?</h3>
    <p>Start at θ = 2. Take one step and watch the position, direction average m, and squared-gradient average v. The fixed curve is f(θ) = θ² / 2; its gradient is g = θ.</p>
    <figure>
      <svg viewBox="0 0 620 260" role="img" aria-label={`Bowl-shaped loss, step ${state.t}, parameter ${number(state.theta)}, loss ${number(bowlLoss(state.theta))}`}>
        <line x1="42" y1="216" x2="578" y2="216" className="lab-axis" />
        <line x1={x(0)} y1="26" x2={x(0)} y2="220" className="lab-axis" />
        <path d={curve} className="lab-curve" />
        <text x="44" y="24">f(θ) = θ² / 2</text>
        <text x={x(-2)} y="240" textAnchor="middle">−2</text>
        <text x={x(0)} y="240" textAnchor="middle">0</text>
        <text x={x(2)} y="240" textAnchor="middle">2</text>
        <text x="592" y="240" textAnchor="middle">θ</text>
        {history.slice(0,-1).map(item => <circle key={item.t} cx={x(item.theta)} cy={y(bowlLoss(item.theta))} r="3" className="lab-trail" />)}
        <circle cx={x(state.theta)} cy={y(bowlLoss(state.theta))} r="7" className="lab-point" />
        <text x={Math.min(540,Math.max(76,x(state.theta)))} y={Math.max(18,y(bowlLoss(state.theta))-17)} textAnchor="middle" className="lab-position">θ = {number(state.theta)}</text>
      </svg>
      <figcaption>Computed from the function above. This is not a paper benchmark or evidence that Adam outperforms other optimizers.</figcaption>
    </figure>
    <div className="lab-control">
      <label htmlFor="adam-alpha">Illustrative learning rate α = {alpha.toFixed(2)}</label>
      <input id="adam-alpha" aria-label="Illustrative learning rate" type="range" min="0.01" max="0.5" step="0.01" value={alpha}
        onChange={event => { setAlpha(Number(event.target.value)); setHistory([]); }} />
    </div>
    <p className="caption">β₁ = 0.9, β₂ = 0.999, ε = 10⁻⁸. We use α = 0.1 to make each move visible; the paper recommends 0.001 by default. Changing the slider restarts the example.</p>
    <dl className="lab-values" aria-label="Current step values">
      <div><dt>Parameter θ</dt><dd><output aria-label="Current parameter">{number(state.theta)}</output></dd></div>
      <div><dt>Loss f(θ)</dt><dd>{number(bowlLoss(state.theta))}</dd></div>
      <div><dt>First moment m</dt><dd>{number(state.m)}</dd></div>
      <div><dt>Second raw moment v</dt><dd>{number(state.v)}</dd></div>
      <div><dt>Corrected m̂</dt><dd>{last ? number(last.mHat) : "—"}</dd></div>
      <div><dt>Corrected v̂</dt><dd>{last ? number(last.vHat) : "—"}</dd></div>
    </dl>
    <p className="lab-step" aria-live="polite">Step {state.t}{last ? `: using the previous gradient g = ${number(last.gradient)}, subtract ${number(last.delta)} from the parameter.` : ": no update yet."}</p>
    <div className="lesson-actions">
      <button className="act" onClick={next} disabled={history.length >= 40}>Take one Adam step</button>
      <button className="act" onClick={() => setHistory([])} disabled={!history.length}>Reset example</button>
      <a href="https://arxiv.org/pdf/1412.6980v9#page=2" target="_blank" rel="noreferrer">Equation source: Algorithm 1 · p.2 ↗</a>
    </div>
    {history.length >= 40 && <p className="caption">Completed 40 steps. Reset or change the learning rate to compare a new trajectory.</p>}
  </section>;
}

function ReadingChapters({ reading }: { reading: PaperReading }) {
  const [active, setActive] = useState(0);
  const [steps, setSteps] = useState(1);
  const chapter = reading.chapters[active] ?? reading.chapters[0];
  const sources = new Map(reading.sources.map(source => [source.id, source]));
  const lines = diagramLines(chapter.diagram);
  const go = (index: number) => { setActive(index); setSteps(1); };
  return <section className="paper-reading" aria-label="Full-paper reading">
    <div className="reading-heading">
      <div><div className="lesson-kicker">FULL PAPER · {reading.sourceVersion}</div><h3>Read the paper, one idea at a time</h3></div>
      <a href={reading.sourceUrl} target="_blank" rel="noreferrer">Open paper ↗</a>
    </div>
    <p className="reading-provenance">{reading.provenance}</p>
    <nav className="chapter-nav" aria-label="Reading chapters">
      {reading.chapters.map((item, index) => <button key={item.id} className="act" aria-current={index === active ? "step" : undefined} onClick={() => go(index)}>{index + 1}. {item.title}</button>)}
    </nav>
    <article className="reading-chapter" aria-labelledby={`chapter-${chapter.id}`}>
      <div className="lesson-kicker">{active + 1} / {reading.chapters.length} · {kindLabel[chapter.kind]}</div>
      <h4 id={`chapter-${chapter.id}`}>{chapter.question}</h4>
      <p className="chapter-explanation">{chapter.explanation}</p>
      <figure>
        <pre className="diagram" role="img" aria-label={diagramAlt(chapter.diagram)}>{(chapter.diagram.type === "steps" ? lines.slice(0, steps) : lines).join("\n")}</pre>
        {chapter.diagram.type === "steps" && steps < lines.length && <button className="act" onClick={() => setSteps(steps + 1)}>Reveal next step</button>}
        <figcaption>{chapter.caption}</figcaption>
      </figure>
      <ul className="chapter-sources" aria-label="Diagram sources">{chapter.sourceIds.map(id => {
        const source = sources.get(id)!;
        return <li key={id}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a> · {source.section}{source.page ? ` · p.${source.page}` : ""}</li>;
      })}</ul>
      <div className="lesson-actions">
        <button className="act" disabled={active === 0} onClick={() => go(active - 1)}>Previous chapter</button>
        <button className="act" disabled={active === reading.chapters.length - 1} onClick={() => go(active + 1)}>Next chapter</button>
      </div>
    </article>
  </section>;
}

export function LessonReading({ lesson, call, demo }: { lesson: MicroLesson; call: Call; demo?: boolean }) {
  if (!lesson.reading) return null;
  return <div className="lesson-reading" lang="en">
    <VideoLesson lesson={lesson} call={call} demo={demo} />
    {/\/1412\.6980(?:v\d+)?(?:[?#].*)?$/.test(lesson.reading.sourceUrl) && <AdamSimulation />}
    <ReadingChapters key={lesson.reading.revision} reading={lesson.reading} />
  </div>;
}
