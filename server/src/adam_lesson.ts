import type { LessonVideo, MicroCard, MicroLesson, Paper, PaperReading } from "../../shared/types.ts";

export const ADAM_PAPER_ID = "W2964121744";
export const ADAM_REVISION = "adam-v9-en-20261210-1";
export const ADAM_SOURCE_URL = "https://arxiv.org/pdf/1412.6980v9";
const source = (id: string, page: number, section: string) => ({ id, page, section, label: "Kingma & Ba · Adam v9", url: `${ADAM_SOURCE_URL}#page=${page}` });

// Authored reading of the versioned full paper, not a generated abstract summary.
// Every diagram is original; experiment diagrams are reading guides, never invented data.
export const ADAM_READING: PaperReading = {
  revision: ADAM_REVISION, language: "en", sourceUrl: ADAM_SOURCE_URL, sourceVersion: "arXiv:1412.6980v9",
  provenance: "A curated reading of the full Adam paper, including an appendix reading guide, supplementary momentum intuition from Distill, and later convergence research. Diagrams are original teaching illustrations; numerical examples are not paper experiments.",
  sources: [
    source("intro", 1, "§1 · Problem and motivation"), source("algorithm", 2, "Algorithm 1 / §2"),
    source("bias", 3, "§3 · Equations 1–4"), source("theory", 4, "§4 · Theorem 4.1"),
    source("related", 5, "§5 · RMSProp / AdaGrad"), source("experiments", 6, "§6.1–6.2 / Figure 1"),
    source("cnn", 7, "§6.3 / Figures 2–3"), source("ablation", 8, "§6.4 / Figure 4"),
    source("extensions", 9, "§7.1–7.2 / Algorithm 2"), source("appendix", 12, "§10.1 · pp.12–15"),
    { id: "momentum", label: "Gabriel Goh · Why Momentum Really Works", url: "https://distill.pub/2017/momentum/", section: "2017 · Interactive explanation of quadratics and momentum" },
    { id: "later", label: "Reddi, Kale & Kumar · On the Convergence of Adam and Beyond", url: "https://arxiv.org/abs/1904.09237", section: "ICLR 2018 · Follow-up research, separate from the original Adam paper" },
    { id: "author", label: "Diederik P. Kingma · Author homepage", url: "https://dpkingma.com/", section: "Author and paper background; not a separate Adam implementation" },
  ],
  chapters: [
    { id: "question", title: "Why Adam?", question: "How do you choose a step when the downhill direction keeps changing?", kind: "paper", sourceIds: ["intro", "author"],
      explanation: "Imagine training as adjusting a knob: its position is a parameter, the curve height is loss, and the slope is the gradient. Mini-batches can give different slopes. We want to remember direction while adapting the step to the gradient scale.",
      diagram: { type: "cycle", steps: ["Parameter θ", "Compute gradient g", "Form an update", "New parameter"] }, caption: "Original process diagram: each update returns to the same optimization loop. The author homepage provides paper background." },
    { id: "intuition", title: "Two memories", question: "What happens when one memory tracks direction and the other tracks scale?", kind: "paper", sourceIds: ["algorithm", "momentum"],
      explanation: "Picture the first memory as a direction pointer and the second as a ruler. The pointer combines recent gradients; the ruler tracks squared-gradient magnitude. A mean of squares is not variance with the mean subtracted.",
      diagram: { type: "graph", nodes: [{ id: "g", label: "Current gradient g" }, { id: "m", label: "Direction memory m" }, { id: "v", label: "Squared memory v" }, { id: "u", label: "Parameter update" }], edges: [{ from: "g", to: "m" }, { from: "g", to: "v", label: "Square" }, { from: "m", to: "u" }, { from: "v", to: "u", label: "Scale" }] },
      caption: "Original information-flow diagram. Distill explains momentum with quadratics; we borrow the observable curve setting without treating momentum results as Adam theorems." },
    { id: "algorithm", title: "Unpack the update", question: "What exactly does each step compute?", kind: "paper", sourceIds: ["algorithm"],
      explanation: "t is the step, g is the current gradient, and m and v start at zero. β₁ and β₂ control how much memory is retained. α is the learning rate; ε prevents a zero denominator. Hats mark corrected estimates. Vector updates act coordinate by coordinate.",
      diagram: { type: "steps", lines: [
        { expr: "gₜ = ∇fₜ(θₜ₋₁)", why: "Read this step’s gradient" },
        { expr: "mₜ = β₁mₜ₋₁ + (1−β₁)gₜ", why: "Update direction memory" },
        { expr: "vₜ = β₂vₜ₋₁ + (1−β₂)gₜ²", why: "Update scale memory" },
        { expr: "m̂ₜ = mₜ/(1−β₁ᵗ)", why: "Correct zero initialization" },
        { expr: "v̂ₜ = vₜ/(1−β₂ᵗ)", why: "Correct zero initialization" },
        { expr: "θₜ = θₜ₋₁ − αm̂ₜ/(√v̂ₜ+ε)", why: "Form the parameter update" },
      ] }, caption: "Redrawn from Algorithm 1. Reveal one step at a time; ε is outside the square root." },
    { id: "bias", title: "Why correct the bias?", question: "Why should the first observation compete with a 90% weight on zero?", kind: "worked-example", sourceIds: ["bias", "algorithm"],
      explanation: "Suppose the gradient stays at 2 and β₁=0.9. The first memory is only 0.2 because the zero initial value still has 90% of the weight. Divide by the accumulated weight, 0.1, to recover 2. This constant-gradient example isolates initialization; it does not imply perfect estimates for changing gradients.",
      diagram: { type: "steps", lines: [
        { expr: "m₀ = 0, g₁ = 2", why: "Set up an original example" }, { expr: "m₁ = 0.9×0 + 0.1×2 = 0.2", why: "Update the memory" },
        { expr: "1−0.9¹ = 0.1", why: "Accumulated weight" }, { expr: "m̂₁ = 0.2/0.1 = 2", why: "Remove initialization shrinkage" },
      ] }, caption: "Original calculation; see the geometric weight sum in §3 for the general expansion. Correcting initialization does not remove every estimation error." },
    { id: "example", title: "Take one step", question: "Starting at θ=2, where does Adam move?", kind: "worked-example", sourceIds: ["algorithm"],
      explanation: "Use the interactive bowl-shaped loss below: f(θ)=θ²/2, so g=θ. To make the movement visible, this teaching example uses α=0.1, β₁=0.9, β₂=0.999, and ε=10⁻⁸. It is not a training benchmark. The paper’s default learning rate is 0.001.",
      diagram: { type: "table", head: ["Quantity", "First step"], rows: [["g / m / v", "2 / 0.2 / 0.004"], ["m̂ / v̂", "2 / 4"], ["New θ", "About 1.9"]] },
      caption: "Calculated independently from Algorithm 1. Including ε gives 1.9000000005; the table rounds this value." },
    { id: "related", title: "Compare related methods", question: "Are smoothing direction and scaling gradients the same operation?", kind: "critical-reading", sourceIds: ["related", "momentum"],
      explanation: "Think of two switches: one controls direction memory, the other scale memory. Their effects differ. Calling the combination “momentum plus RMSProp” in any order overlooks whether scaling precedes averaging and how initialization is corrected.",
      diagram: { type: "table", head: ["Feature", "Question to ask"], rows: [["Direction", "Average first or scale first?"], ["Scale", "Accumulated history or decaying memory?"], ["Initialization", "Is zero initialization corrected?"]] }, caption: "Original comparison framework. Check each feature against the equations in §5; the algorithms are not claimed to be equivalent." },
    { id: "experiments", title: "Read the experiments", question: "What does a falling curve actually establish?", kind: "critical-reading", sourceIds: ["experiments", "cnn"],
      explanation: "Read the axes, then inspect the task and tuning procedure. Figure 1 covers logistic regression, Figure 2 multilayer networks, and Figure 3 a CIFAR-10 convolutional network. Training objectives over iterations do not establish test-set generalization or a ranking across all tasks.",
      diagram: { type: "cycle", steps: ["Task and data", "Both axes", "Tuning and controls", "Scope of the conclusion"] }, caption: "A guide to reading experiments. Open the original figures to check them; no experimental data points have been guessed or redrawn here." },
    { id: "ablation", title: "Read the ablation", question: "Which single change would isolate the effect of bias correction?", kind: "critical-reading", sourceIds: ["ablation"],
      explanation: "Compare runs with and without correction, then examine sensitivity to learning rates and memory parameters. Figure 4 does this for a VAE. Distinguish early from later training and avoid generalizing one setting to every training run.",
      diagram: { type: "graph", nodes: [{ id: "a", label: "Same training setup" }, { id: "b", label: "Keep correction" }, { id: "c", label: "Remove correction" }, { id: "d", label: "Compare loss and stability" }], edges: [{ from: "a", to: "b" }, { from: "a", to: "c" }, { from: "b", to: "d" }, { from: "c", to: "d" }] }, caption: "Original ablation-design diagram corresponding to Figure 4. It contains no invented performance percentages." },
    { id: "theory", title: "Theory and later corrections", question: "Does a convergence analysis guarantee convergence for every training run?", kind: "critical-reading", sourceIds: ["theory", "appendix", "later"],
      explanation: "No. The original analysis concerns online convex optimization under assumptions, with decaying learning rates and first-moment coefficients. Reddi and colleagues later identified problems in that analysis and gave convex counterexamples where Adam fails to converge. The original claim is not a universal guarantee.",
      diagram: { type: "cycle", steps: ["List assumptions", "Check the proof", "Look for counterexamples", "Limit the conclusion"] }, caption: "The original §4 and appendix are attributed separately from the ICLR 2018 follow-up. This is a critical-reading guide." },
    { id: "appendix", title: "Navigate the appendix", question: "Where does the update rule enter the proof?", kind: "critical-reading", sourceIds: ["appendix", "later"],
      explanation: "Start with the tangent inequality for convexity, substitute the update into a distance difference, then check whether the accumulated terms are actually bounded. The appendix contains supporting lemmas and the main proof. This reading route locates the argument; it does not repair the gaps identified by later work.",
      diagram: { type: "steps", lines: [
        { expr: "fₜ(θₜ)−fₜ(θ*) ≤ gₜᵀ(θₜ−θ*)", why: "Convex tangent bound" },
        { expr: "Expand (θₜ₊₁−θ*)²", why: "Substitute the update" },
        { expr: "Sum steps and check each term", why: "Check bounds and lemma assumptions" },
      ] }, caption: "Original proof-reading outline, not an endorsement of the original theorem’s validity. θ* is the fixed comparison parameter." },
    { id: "extensions", title: "AdaMax and parameter averaging", question: "What changes if the scale memory uses a maximum?", kind: "paper", sourceIds: ["extensions"],
      explanation: "AdaMax replaces the second-moment scale with a decaying maximum of past magnitudes; direction memory still receives first-moment correction. Parameter averaging is a separate choice: it averages the parameter trajectory, not the gradients. Keep these operations distinct.",
      diagram: { type: "steps", lines: [
        { expr: "uₜ = max(β₂uₜ₋₁, |gₜ|)", why: "AdaMax scale memory" },
        { expr: "θₜ = θₜ₋₁ − αmₜ/((1−β₁ᵗ)uₜ)", why: "Algorithm 2" },
        { expr: "θ̄ₜ = β₂θ̄ₜ₋₁ + (1−β₂)θₜ", why: "Separate: parameter averaging" },
      ] }, caption: "Redrawn from §7. The paper also corrects initialization when parameter averaging starts at zero." },
  ],
};

export const ADAM_CARDS: MicroCard[] = [
  { kind: "hook", title: "Why can downhill steps wobble?", body: "Mini-batches give different slopes. Can we remember direction while adjusting each step’s size?", diagram: { type: "cycle", steps: ["Measure slope", "Remember direction", "Adjust step", "Move"] }, caption: "Teaching diagram based on Adam §1–2." },
  { kind: "intuition", title: "A pointer and a ruler", body: "The pointer combines recent slopes; the ruler tracks their magnitude. Together, they make the update depend on more than one observation.", diagram: ADAM_READING.chapters[1].diagram, caption: "Original diagram based on Algorithm 1." },
  { kind: "example", title: "One bowl-shaped world", body: "Parameter θ is the knob position; loss f(θ)=θ²/2 is height. The gradient is g=θ. Starting at θ=2, we can calculate the first step.", diagram: { type: "curve", points: [4.5, 2, .5, 0, .5, 2, 4.5], label: "f(θ)=θ²/2" }, caption: "Original function samples at θ=−3…3; not a paper experiment." },
  { kind: "definition", title: "Update the two memories", body: "m averages gradients exponentially; v averages squared gradients exponentially. β₁ and β₂ set how much old memory remains.", math: "mₜ=β₁mₜ₋₁+(1−β₁)gₜ\nvₜ=β₂vₜ₋₁+(1−β₂)gₜ²", plain: "Combine direction and estimate scale; v is an uncentered second moment, not centered variance." },
  { kind: "notice", title: "Correct, then move", body: "Hats mark correction for zero initialization. α is the learning rate; ε prevents a zero denominator. Work through the calculation in the reading.", math: "m̂ₜ=mₜ/(1−β₁ᵗ), v̂ₜ=vₜ/(1−β₂ᵗ)\nθₜ=θₜ₋₁−αm̂ₜ/(√v̂ₜ+ε)", caption: "Source: Adam Algorithm 1, p.2." },
  { kind: "check", title: "Question 1 · Check your understanding", body: "Try it yourself before revealing the answer.", question: { n: 1, ask: "With g=2, β₁=0.9, and m₀=0, what is the corrected first moment m̂₁?", answer: "2. First m₁=0.2; then divide by 1−0.9=0.1.", type: "computational" } },
];

export function adamLesson(paper: Paper, video: LessonVideo): MicroLesson {
  if (paper.id !== ADAM_PAPER_ID) throw new Error("This curated full-paper lesson is only for Adam.");
  return { paper, cards: ADAM_CARDS, model: "Curated full-paper reading · Adam v9", cached: true, reading: ADAM_READING, video };
}

// A versioned production script. Used both by server-side API and operator/plugin generation.
export const ADAM_VIDEO_PROMPT = `Create an approximately 150-second, 16:9 landscape educational explainer about Adam. Use clear English narration and English subtitles, with no avatar or on-screen presenter. All narration, subtitles, diagram labels, titles, and production instructions must be in English. Preserve the narration below. Audience: beginners who know what a gradient is. Outcome: understand and calculate one Adam update.

Title: Adam: Memory for Direction, Scale for Each Step.
Art direction: charcoal background, warm white structure, gold current state and muted teal history. Crisp technical motion graphics, large readable equations, at most seven labels at a time. Build each diagram progressively; show consequences rather than decorative movement. Use one sustained original example, a one-dimensional bowl f(theta)=theta^2/2. Label it as an original teaching example, not a benchmark. Never invent experimental curves, speed rankings or percentages. Keep each source citation visible during its scene; list references at the end. Do not copy third-party visual assets. Preserve natural narration speed; timing is approximate.

Evidence sources:
- Primary paper, versioned full text: https://arxiv.org/pdf/1412.6980v9
- Author background: https://dpkingma.com/
- Supplementary momentum intuition, not Adam's theorem: https://distill.pub/2017/momentum/
- Follow-up convergence analysis, ICLR 2018, not part of the original Adam paper: https://arxiv.org/abs/1904.09237

Scene 1, about 15 seconds: Draw the bowl and a gold parameter point on its slope. Show minibatch gradient estimates varying.
Narration: “Training a model is like adjusting knobs to reduce a loss. But the gradient from each mini-batch can be noisy. Adam keeps two memories: direction and scale.”
Citation: Kingma & Ba, Adam v9, sections 1–2.

Scene 2, about 20 seconds: Split the same gradient signal into two memory channels. The left keeps signed direction; the right squares it before accumulation. Fade older contributions gradually.
Narration: “The first memory combines recent directions. The second tracks the magnitude of squared gradients. Picture a direction pointer, paired with an adaptive ruler. That second memory is not variance with the mean subtracted.”
Citation: Algorithm 1, p.2; supplementary intuition: Goh, Distill 2017.

Scene 3, about 25 seconds: Introduce theta (parameter), g (gradient), t (step), m/v (the two memories) and beta (retained fraction). Reveal m_t=beta1*m_(t-1)+(1-beta1)*g_t, then v_t=beta2*v_(t-1)+(1-beta2)*g_t^2. Separately reveal mhat=m/(1-beta1^t) and vhat=v/(1-beta2^t). Avoid crowding all equations at once.
Narration: “Both memories start at zero, which makes the first few estimates too small. Dividing by the accumulated weights corrects this initialization effect.”
Citation: Adam sections 2–3, pp.2–3.

Scene 4, about 30 seconds: Label ORIGINAL TEACHING EXAMPLE, NOT A PAPER EXPERIMENT. Keep f(theta)=theta^2/2 and theta0=2 on screen. Set alpha=.1, beta1=.9, beta2=.999, epsilon=10^-8. Reveal g1=2, m1=.2, v1=.004, mhat1=2, vhat1=4, theta1 approximately 1.9. Move the point from 2 to 1.9 while separately highlighting numerator and denominator. Epsilon stays OUTSIDE the square root.
Narration: “Here, we set the learning rate to zero point one, so the move is easy to see. After correction, the direction is two, and the squared scale is four. Multiply the learning rate by the direction. Divide by the square root of the second-moment estimate, plus epsilon. The parameter moves from two to about one point nine. The paper’s default learning rate is zero point zero zero one. This example explains the calculation; it does not compare which optimizer is best.”
Citation: Algorithm 1, p.2.

Scene 5, about 20 seconds: Show three progressively connected lenses: task, axes, comparison conditions. Reference Figures 1–4, pp.6–8. Do not draw guessed experimental values.
Narration: “When reading experiments, ask: what is the task, what do the axes measure, and is the comparison fair? Lower training loss does not mean the best test performance, or faster progress on every problem.”
Citation: Adam section 6, Figures 1–4, pp.6–8.

Scene 6, about 20 seconds: Branch Adam into AdaMax (original section 7) and follow-up convergence research (ICLR 2018), visibly distinguishing provenance. Illustrate a fading maximum envelope for AdaMax, not an invented performance chart.
Narration: “The original paper also introduces AdaMax, whose scale uses a decaying maximum of past magnitudes. Read convergence theory together with its assumptions. Later research identified problems in the original analysis and constructed examples where Adam does not converge. Widely used does not mean universally guaranteed.”
Citation: Adam sections 4/7 and appendix; Reddi, Kale & Kumar, ICLR 2018.

Scene 7, about 20 seconds: Return to the same bowl and ask: if g1=2, m0=0 and beta1=.9, what is the bias-corrected first moment? Hold the question before the narrator refers back to the reasoning. Close with sources and a visual invitation to the interactive lesson.
Narration: “Pause and think: why is the answer two, rather than zero point two? Back in the reading panel, advance one step yourself and watch how the two memories and the parameter change.”
End references: original paper, author background, supplementary visualization, follow-up paper. Keep the differences explicit.
`;
