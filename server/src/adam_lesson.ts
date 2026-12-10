import type { LessonVideo, MicroCard, MicroLesson, Paper, PaperReading } from "../../shared/types.ts";

export const ADAM_PAPER_ID = "W2964121744";
export const ADAM_REVISION = "adam-v9-zh-20261210-1";
export const ADAM_SOURCE_URL = "https://arxiv.org/pdf/1412.6980v9";
const source = (id: string, page: number, section: string) => ({ id, page, section, label: "Kingma & Ba · Adam v9", url: `${ADAM_SOURCE_URL}#page=${page}` });

// Authored reading of the versioned full paper, not a generated abstract summary.
// Every diagram is original; experiment diagrams are reading guides, never invented data.
export const ADAM_READING: PaperReading = {
  revision: ADAM_REVISION, language: "zh-CN", sourceUrl: ADAM_SOURCE_URL, sourceVersion: "arXiv:1412.6980v9",
  provenance: "基于全文编写并核对的 Adam 样例；覆盖正文与附录阅读路径，补充 Distill 动量解释及后续收敛研究。图解为原创教学重绘，数值例子不是论文实验。",
  sources: [
    source("intro", 1, "§1 · 问题与动机"), source("algorithm", 2, "Algorithm 1 / §2"),
    source("bias", 3, "§3 · Equations 1–4"), source("theory", 4, "§4 · Theorem 4.1"),
    source("related", 5, "§5 · RMSProp / AdaGrad"), source("experiments", 6, "§6.1–6.2 / Figure 1"),
    source("cnn", 7, "§6.3 / Figures 2–3"), source("ablation", 8, "§6.4 / Figure 4"),
    source("extensions", 9, "§7.1–7.2 / Algorithm 2"), source("appendix", 12, "§10.1 · pp.12–15"),
    { id: "momentum", label: "Gabriel Goh · Why Momentum Really Works", url: "https://distill.pub/2017/momentum/", section: "2017 · 二次函数与动量的交互式解释" },
    { id: "later", label: "Reddi, Kale & Kumar · On the Convergence of Adam and Beyond", url: "https://arxiv.org/abs/1904.09237", section: "ICLR 2018 · 后续研究，不属于 Adam 原文" },
    { id: "author", label: "Diederik P. Kingma · 作者主页", url: "https://dpkingma.com/", section: "作者与论文背景；不是独立的 Adam 项目实现" },
  ],
  chapters: [
    { id: "question", title: "为什么需要 Adam", question: "下坡方向一直抖动，该怎样决定下一步？", kind: "paper", sourceIds: ["intro", "author"],
      explanation: "先把训练想成调节一个旋钮：旋钮位置是参数，曲线高度是损失，坡度是梯度。每个小批次给出的坡度可能不同；我们希望同时记住方向，并根据梯度尺度调整步幅。",
      diagram: { type: "cycle", steps: ["参数 θ", "计算梯度 g", "形成更新量", "新的参数"] }, caption: "原创流程示意：每次更新都会回到同一个优化循环。作者主页用于核对论文背景。" },
    { id: "intuition", title: "两份记忆", question: "一个记方向，一个记尺度，会发生什么？", kind: "paper", sourceIds: ["algorithm", "momentum"],
      explanation: "把第一份记忆想成方向指针，把第二份想成刻度尺。指针把近期梯度合在一起；刻度尺记录梯度平方的量级。注意：平方的平均不是减去均值后的方差。",
      diagram: { type: "graph", nodes: [{ id: "g", label: "当前梯度 g" }, { id: "m", label: "方向记忆 m" }, { id: "v", label: "平方记忆 v" }, { id: "u", label: "参数更新" }], edges: [{ from: "g", to: "m" }, { from: "g", to: "v", label: "平方" }, { from: "m", to: "u" }, { from: "v", to: "u", label: "缩放" }] },
      caption: "原创信息流图。Distill 用二次函数解释动量；这里借用可观察的曲线场景，不把动量的结论直接当成 Adam 定理。" },
    { id: "algorithm", title: "拆开更新公式", question: "每一步究竟计算什么？", kind: "paper", sourceIds: ["algorithm"],
      explanation: "t 是步数，g 是当前位置梯度，m 和 v 从零开始；β₁、β₂控制记忆保留比例。α 是学习率，ε避免分母为零。帽号表示校正后的估计，多维情形逐坐标计算。",
      diagram: { type: "steps", lines: [
        { expr: "gₜ = ∇fₜ(θₜ₋₁)", why: "读取本步梯度" },
        { expr: "mₜ = β₁mₜ₋₁ + (1−β₁)gₜ", why: "更新方向记忆" },
        { expr: "vₜ = β₂vₜ₋₁ + (1−β₂)gₜ²", why: "更新尺度记忆" },
        { expr: "m̂ₜ = mₜ/(1−β₁ᵗ)", why: "校正零初始化" },
        { expr: "v̂ₜ = vₜ/(1−β₂ᵗ)", why: "校正零初始化" },
        { expr: "θₜ = θₜ₋₁ − αm̂ₜ/(√v̂ₜ+ε)", why: "形成参数更新" },
      ] }, caption: "按 Algorithm 1 重绘；点按逐步展开，注意 ε 在平方根外。" },
    { id: "bias", title: "为什么校正", question: "第一份观测，为什么不应该被当成九成的零？", kind: "worked-example", sourceIds: ["bias", "algorithm"],
      explanation: "假设梯度始终是 2，β₁=0.9。第一步记忆只有 0.2，因为初值零还占了九成权重；除以已积累的权重 0.1 后回到 2。这个恒定梯度例子隔离了初始化的影响，并不表示非平稳梯度能被完美估计。",
      diagram: { type: "steps", lines: [
        { expr: "m₀ = 0, g₁ = 2", why: "设置原创例子" }, { expr: "m₁ = 0.9×0 + 0.1×2 = 0.2", why: "更新记忆" },
        { expr: "1−0.9¹ = 0.1", why: "已累计权重" }, { expr: "m̂₁ = 0.2/0.1 = 2", why: "除去零初始化的缩小" },
      ] }, caption: "原创手算；一般展开见 §3 的几何权重和。校正初始化不等于消除所有估计误差。" },
    { id: "example", title: "亲手走一步", question: "从 θ=2 出发，Adam 会走到哪里？", kind: "worked-example", sourceIds: ["algorithm"],
      explanation: "使用下方可交互的碗形损失 f(θ)=θ²/2，所以 g=θ。为看清移动，教学例子设 α=0.1；β₁=0.9、β₂=0.999、ε=10⁻⁸。这不是训练基准，也不是论文默认学习率 0.001。",
      diagram: { type: "table", head: ["量", "第一步"], rows: [["g / m / v", "2 / 0.2 / 0.004"], ["m̂ / v̂", "2 / 4"], ["θ 新值", "约 1.9"]] },
      caption: "由 Algorithm 1 独立计算；保留 ε 时新值为 1.9000000005，表中取近似值。" },
    { id: "related", title: "与前辈比较", question: "平滑方向和缩放梯度，是同一件事吗？", kind: "critical-reading", sourceIds: ["related", "momentum"],
      explanation: "用两只开关理解：第一只控制方向记忆，第二只控制尺度记忆。它们影响不同；把组合方法说成任意顺序的“动量加 RMSProp”会忽略先缩放还是先平均，以及初始化校正的差别。",
      diagram: { type: "table", head: ["观察项", "要问的问题"], rows: [["方向", "先平均还是先缩放？"], ["尺度", "累积历史还是衰减记忆？"], ["初值", "有没有校正零初始化？"]] }, caption: "原创比较框架，阅读 §5 时逐项对照公式；没有声称三种算法完全等价。" },
    { id: "experiments", title: "怎样读实验图", question: "一条下降曲线，究竟证明了什么？", kind: "critical-reading", sourceIds: ["experiments", "cnn"],
      explanation: "先读坐标轴，再看任务和调参方法。Figure 1 是逻辑回归，Figure 2 是多层网络，Figure 3 是 CIFAR-10 卷积网络；它们显示训练目标随迭代变化，不能直接替代测试集泛化或所有任务的排名。",
      diagram: { type: "cycle", steps: ["任务与数据", "横纵坐标", "调参与对照", "结论适用范围"] }, caption: "实验阅读路线图；请打开原图核对。这里没有重新绘制或猜测任何实验数据点。" },
    { id: "ablation", title: "消融看什么", question: "要判断校正项有没有用，应该只改哪一件事？", kind: "critical-reading", sourceIds: ["ablation"],
      explanation: "把带校正和不带校正作为一对对照，再沿学习率和记忆参数检查敏感性。原文 Figure 4 在 VAE 上做了这种比较；读图时区分训练早期和后期，不把某个设置的结果推广到所有训练。",
      diagram: { type: "graph", nodes: [{ id: "a", label: "相同训练设置" }, { id: "b", label: "保留校正" }, { id: "c", label: "移除校正" }, { id: "d", label: "比较损失与稳定性" }], edges: [{ from: "a", to: "b" }, { from: "a", to: "c" }, { from: "b", to: "d" }, { from: "c", to: "d" }] }, caption: "原创消融设计图，对应 Figure 4；图中不包含虚构的优势百分比。" },
    { id: "theory", title: "定理与后续修正", question: "论文写了收敛分析，就意味着任何训练都能收敛吗？", kind: "critical-reading", sourceIds: ["theory", "appendix", "later"],
      explanation: "不能。原文讨论带假设的在线凸优化，并采用衰减的学习率和一阶记忆系数。后续 Reddi 等人的论文指出原分析的问题，并给出 Adam 不收敛的凸问题反例；因此不能把原文声明包装为普遍保证。",
      diagram: { type: "cycle", steps: ["列出假设", "检查证明", "寻找反例", "限定结论"] }, caption: "原文 §4 / 附录与 ICLR 2018 后续研究分开标注；这是批判性阅读路径。" },
    { id: "appendix", title: "附录怎么读", question: "证明中，算法公式是在哪一步进入的？", kind: "critical-reading", sourceIds: ["appendix", "later"],
      explanation: "可先练习凸性的切线不等式，再把更新规则代入距离差，最后检查累加项是否真的被控制。附录包含支持引理与主定理证明；这条路线帮助定位论证，并不声称已经修复后续论文指出的漏洞。",
      diagram: { type: "steps", lines: [
        { expr: "fₜ(θₜ)−fₜ(θ*) ≤ gₜᵀ(θₜ−θ*)", why: "凸性切线界" },
        { expr: "展开 (θₜ₊₁−θ*)²", why: "代入更新规则" },
        { expr: "逐步累加与逐项检查", why: "追踪边界项及引理条件" },
      ] }, caption: "原创证明阅读提纲，不是对原文定理有效性的背书。θ* 表示用于比较的固定参数。" },
    { id: "extensions", title: "AdaMax 与参数平均", question: "如果尺度记忆改成最大值，算法会怎样变？", kind: "paper", sourceIds: ["extensions"],
      explanation: "AdaMax 用衰减的历史最大幅度替换二阶矩尺度；方向记忆仍保留一阶校正。另一个独立选择是对参数轨迹做平均：它平均的是参数，不是梯度。把这两种操作分开理解。",
      diagram: { type: "steps", lines: [
        { expr: "uₜ = max(β₂uₜ₋₁, |gₜ|)", why: "AdaMax 的尺度记忆" },
        { expr: "θₜ = θₜ₋₁ − αmₜ/((1−β₁ᵗ)uₜ)", why: "Algorithm 2" },
        { expr: "θ̄ₜ = β₂θ̄ₜ₋₁ + (1−β₂)θₜ", why: "另一个选择：参数平均" },
      ] }, caption: "按 §7 重绘；参数平均从零开始时，原文另有初始化校正。" },
  ],
};

export const ADAM_CARDS: MicroCard[] = [
  { kind: "hook", title: "为什么下坡还会走不稳？", body: "不同小批次给出不同坡度。我们能不能既记住方向，又调整每一步的大小？", diagram: { type: "cycle", steps: ["测坡度", "记方向", "调步幅", "移动"] }, caption: "教学示意，依据 Adam §1–2。" },
  { kind: "intuition", title: "方向指针与刻度尺", body: "方向指针综合最近的坡度；刻度尺追踪坡度大小。两个角色合作，让更新不只听当前一次观测。", diagram: ADAM_READING.chapters[1].diagram, caption: "原创图解，依据 Algorithm 1。" },
  { kind: "example", title: "同一个碗形世界", body: "参数 θ 是旋钮位置，损失 f(θ)=θ²/2 是高度。梯度 g=θ；从 θ=2 出发，我们能完整手算第一步。", diagram: { type: "curve", points: [4.5, 2, .5, 0, .5, 2, 4.5], label: "f(θ)=θ²/2" }, caption: "原创函数采样 θ=−3…3；不是论文实验曲线。" },
  { kind: "definition", title: "两份记忆如何更新", body: "m 是梯度的指数移动平均，v 是梯度平方的指数移动平均。β₁、β₂决定旧记忆留下多少。", math: "mₜ=β₁mₜ₋₁+(1−β₁)gₜ\nvₜ=β₂vₜ₋₁+(1−β₂)gₜ²", plain: "先综合方向，再估计尺度；v 不是通常意义的中心方差。" },
  { kind: "notice", title: "校正后，再移动", body: "帽号表示除去零初始化导致的缩小。α 是学习率，ε 是防止零分母的小正数；完整手算见精读章节。", math: "m̂ₜ=mₜ/(1−β₁ᵗ), v̂ₜ=vₜ/(1−β₂ᵗ)\nθₜ=θₜ₋₁−αm̂ₜ/(√v̂ₜ+ε)", caption: "出处：Adam Algorithm 1，p.2。" },
  { kind: "check", title: "Question 1 · 检查理解", body: "先自己判断，再展开答案。", question: { n: 1, ask: "第一步 g=2、β₁=0.9、m₀=0，校正后的 m̂₁ 是多少？", answer: "2。m₁=0.2，再除以 1−0.9=0.1。", type: "computational" } },
];

export function adamLesson(paper: Paper, video: LessonVideo): MicroLesson {
  if (paper.id !== ADAM_PAPER_ID) throw new Error("This curated full-paper lesson is only for Adam.");
  return { paper, cards: ADAM_CARDS, model: "Curated full-paper reading · Adam v9", cached: true, reading: ADAM_READING, video };
}

// A versioned production script. Used both by server-side API and operator/plugin generation.
export const ADAM_VIDEO_PROMPT = `Create an approximately 150-second, 16:9 landscape educational explainer about Adam. Use clear Mandarin Chinese narration and Chinese subtitles, with no avatar or on-screen presenter. The production instructions are in English; preserve the exact Chinese narration below. Audience: beginners who know what a gradient is. Outcome: understand and calculate one Adam update.

Title: Adam: Memory for Direction, Scale for Each Step.
Art direction: charcoal background, warm white structure, gold current state and muted teal history. Crisp technical motion graphics, large readable equations, at most seven labels at a time. Build each diagram progressively; show consequences rather than decorative movement. Use one sustained original example, a one-dimensional bowl f(theta)=theta^2/2. Label it as an original teaching example, not a benchmark. Never invent experimental curves, speed rankings or percentages. Keep each source citation visible during its scene; list references at the end. Do not copy third-party visual assets. Preserve natural narration speed; timing is approximate.

Evidence sources:
- Primary paper, versioned full text: https://arxiv.org/pdf/1412.6980v9
- Author background: https://dpkingma.com/
- Supplementary momentum intuition, not Adam's theorem: https://distill.pub/2017/momentum/
- Follow-up convergence analysis, ICLR 2018, not part of the original Adam paper: https://arxiv.org/abs/1904.09237

Scene 1, about 15 seconds: Draw the bowl and a gold parameter point on its slope. Show minibatch gradient estimates varying.
Narration: “训练模型像调节旋钮，让损失降低。可每个小批次给出的梯度会抖动。Adam 的办法，是同时记住方向和尺度。”
Citation: Kingma & Ba, Adam v9, sections 1–2.

Scene 2, about 20 seconds: Split the same gradient signal into two memory channels. The left keeps signed direction; the right squares it before accumulation. Fade older contributions gradually.
Narration: “第一份记忆综合近期方向，第二份记忆追踪梯度平方的量级。想象一支方向指针，加上一把会适应的刻度尺。第二份不是减去均值后的方差。”
Citation: Algorithm 1, p.2; supplementary intuition: Goh, Distill 2017.

Scene 3, about 25 seconds: Introduce theta (parameter), g (gradient), t (step), m/v (the two memories) and beta (retained fraction). Reveal m_t=beta1*m_(t-1)+(1-beta1)*g_t, then v_t=beta2*v_(t-1)+(1-beta2)*g_t^2. Separately reveal mhat=m/(1-beta1^t) and vhat=v/(1-beta2^t). Avoid crowding all equations at once.
Narration: “从零开始的记忆，在最初几步被零拉小。我们除以已累计的权重，校正这个初始化影响。”
Citation: Adam sections 2–3, pp.2–3.

Scene 4, about 30 seconds: Label ORIGINAL TEACHING EXAMPLE, NOT A PAPER EXPERIMENT. Keep f(theta)=theta^2/2 and theta0=2 on screen. Set alpha=.1, beta1=.9, beta2=.999, epsilon=10^-8. Reveal g1=2, m1=.2, v1=.004, mhat1=2, vhat1=4, theta1 approximately 1.9. Move the point from 2 to 1.9 while separately highlighting numerator and denominator. Epsilon stays OUTSIDE the square root.
Narration: “这里把学习率设成零点一，方便看清移动。校正后方向是二，尺度平方是四。用学习率乘方向，再除以尺度的平方根加 epsilon，参数就从二走到约一点九。论文的默认学习率是零点零零一；我们的例子用于理解，不用于比较算法优劣。”
Citation: Algorithm 1, p.2.

Scene 5, about 20 seconds: Show three progressively connected lenses: task, axes, comparison conditions. Reference Figures 1–4, pp.6–8. Do not draw guessed experimental values.
Narration: “读实验时，要先问任务是什么、坐标轴测什么、对照是否公平。训练损失下降，不等于测试集最好，也不意味着所有问题都更快。”
Citation: Adam section 6, Figures 1–4, pp.6–8.

Scene 6, about 20 seconds: Branch Adam into AdaMax (original section 7) and follow-up convergence research (ICLR 2018), visibly distinguishing provenance. Illustrate a fading maximum envelope for AdaMax, not an invented performance chart.
Narration: “原文还给出 AdaMax，用衰减的历史最大幅度作尺度。收敛理论则必须带着假设读；后续研究指出原分析的问题，并构造了不收敛反例。不要把常用算法理解成普遍保证。”
Citation: Adam sections 4/7 and appendix; Reddi, Kale & Kumar, ICLR 2018.

Scene 7, about 20 seconds: Return to the same bowl and ask: if g1=2, m0=0 and beta1=.9, what is the bias-corrected first moment? Hold the question before the narrator refers back to the reasoning. Close with sources and a visual invitation to the interactive lesson.
Narration: “暂停想一想：为什么答案是二，而不是零点二？回到精读面板，你可以自己点击下一步，观察两份记忆和参数怎样变化。”
End references: original paper, author background, supplementary visualization, follow-up paper. Keep the differences explicit.
`;
