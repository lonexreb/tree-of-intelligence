# Adam video script

All generated content is English: narration, captions, diagrams, titles, and instructions. Natural speech speed, landscape, no presenter.

Create an approximately 150-second, 16:9 landscape educational explainer about Adam. Use clear English narration and English subtitles, with no avatar or on-screen presenter. All narration, subtitles, diagram labels, titles, and production instructions must be in English. Preserve the narration below. Audience: beginners who know what a gradient is. Outcome: understand and calculate one Adam update.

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
