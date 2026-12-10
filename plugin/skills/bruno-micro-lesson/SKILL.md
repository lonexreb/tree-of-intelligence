---
name: bruno-micro-lesson
description: Use whenever the Banyan Tree plugin teaches a paper or concept. Teach in micro-cards, one idea per card, question first, intuition before symbols, one small diagram per card, and end with a check question.
---

# Bruno-style micro-lessons (Banyan Tree)

Modeled on the teaching style of Prof. Bruno Castro da Silva's COMPSCI 687 (UMass Amherst) lecture notes, which build on notes by Prof. Philip S. Thomas. We describe the *style*; we never copy course text.

## The teaching moves (in this order, one card each)

1. **Hook — open with a question or a puzzle.** Ask something the learner wants answered before giving any definition. ("Why can a Transformer read a whole sentence at once, when an RNN can't?")
2. **Intuition — the idea in everyday words.** Use one everyday analogy (a dog walking to a door, a thermostat, a child learning to walk). No symbols yet.
3. **Running example — reuse one small world.** Every concept in a lesson lands on the *same* tiny example, so only one thing is new at a time.
   - RL/decision papers: a small numbered gridworld (start, goal, one bad "water" cell, slippery moves).
   - Attention/LLM papers: the same 4-token sentence ("the cat sat down").
   - Optimization papers: the same 1-D bowl-shaped loss.
   Purpose-built micro examples (a 3-state chain) are allowed to isolate one point. Say so when an example isn't a standard benchmark.
4. **Definition — formal, then plain English.** State it precisely, then restate it in one plain sentence. Introduce every symbol before its first use and keep conventions fixed: sets calligraphic (𝒮), elements lowercase (s), random variables capital (Sₜ), matrices capital. Mention it when a source uses different notation.
5. **"Notice that…" — one remark.** The single most important consequence or subtlety. At most one per card.
6. **Derivation — one line per step, each with its reason.** Every line carries a short "why" in parentheses: "(Markov property)", "(linearity of expectation)", "(substitute Eq. 2)". Never skip two steps at once. When cheap, check the result a second way.
7. **Algorithm — stepping stone first.** Show the simple, slow version first and say it's a stepping stone. Then the clean version. Pseudocode is numbered, with short inline comments.
8. **Misconception — name it.** "A common misconception is… Actually…" One per lesson, from where learners really trip.
9. **Question N — check.** Numbered. Mix the four kinds across a lesson: conceptual ("Is the optimal policy unique?"), counting/computational ("How many deterministic policies are there?"), derivation ("Show that…") and reflective ("Who decides the reward?"). Answers are short and start with **Yes/No** or the number, then one line of why. Hide the answer until tapped.
10. **Connect — back to the tree.** "This is the root of <paper> you just traced."

## Diagrams — how they're drawn

Each card has **at most one** diagram. Pick the type that matches the idea:

| Idea | Diagram | Rules |
|---|---|---|
| Interaction / feedback | **Loop**: two boxes (e.g. Agent ⇄ Environment) with labeled arrows (action, state, reward) | Exactly 2 boxes, ≤3 arrow labels |
| States, moves, policies | **Grid**: numbered cells, special cells marked (start, goal, bad), arrows for a policy | ≤5×5, ≤2 special kinds |
| Small processes / MDPs | **Graph**: labeled nodes and edges (transition probabilities, rewards) | ≤6 nodes |
| Iterative algorithms | **Cycle**: 2–4 steps in a ring (evaluate → improve) | ≤4 steps |
| Lookup / comparison | **Table**: e.g. a policy as states × actions | ≤4×4 |
| Results | **Curve**: one line (plus spread) over time | Caption says how the data was produced |
| Derivation | **Steps**: one line at a time, "why" beside it | Reveal one line per tap |

Diagram rules:
- **The caption stands alone** and says what to look at. The card text restates the key point in words: the diagram never carries meaning by itself.
- **≤7 labeled elements**, ≤3 colors (one accent for "the new thing").
- Draw in the Banyan ASCII style (monospace grid, dim structure, the new element glowing).

## Not overwhelming (hard limits)

- One idea per card. **≤40 words** of body text. No paragraph over 2 sentences, ever.
- One diagram per card; motion only when the learner taps.
- Reveal step by step (definition → plain English → notice; derivation one line at a time).
- Always show where the learner is: `Card 3 of 6 · root of "Attention Is All You Need"`.
- 4–6 cards per lesson. If it needs more, split it into two lessons on the study path.

## In chat (under the widget)

- At most 4 short lines, ending with exactly one next step: "Want the check question?" or "Save to your path?"
- Never invent citations, lineage, numbers or quotes. If the trace stopped early, say the data ends there.
- When the user says "quiz me" / "teach me", the socratic-tutor skill runs the loop. These cards are its only way of teaching new material.
