# Adam video script v1 — English production prompt

User requested an English prompt. Narration remains Mandarin Chinese; the exact spoken content is unchanged. Approximate timing, natural speech speed, 16:9, no presenter.

Create an approximately 150-second, 16:9 landscape educational explainer about Adam. Use clear Mandarin Chinese narration and Chinese subtitles, with no avatar or on-screen presenter. The production instructions are in English; preserve the exact Chinese narration below. Audience: beginners who know what a gradient is. Outcome: understand and calculate one Adam update.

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

