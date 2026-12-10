import test from "node:test";
import assert from "node:assert/strict";
import { checkLesson } from "../src/cards.ts";

const good = { cards: [
  { kind: "hook", title: "Why attention?", body: "Why can a Transformer read a whole sentence at once?", plain: null, math: null, diagram: null, caption: null, question: null },
  { kind: "intuition", title: "Soft lookup", body: "Each word asks which other words matter.", diagram: { type: "loop", a: "Query", b: "Keys", arrows: [{ label: "match", dir: "a->b" }] } },
  { kind: "definition", title: "Attention", body: "A weighted average of values.", plain: "Look up, then blend.", diagram: { type: "cycle", steps: ["a", "b", "c", "d", "e"] } }, // 5 steps: over limit
  { kind: "check", title: "Question 1", body: "Check your understanding.", question: { n: 1, ask: "Does scaling change the argmax?", answer: "No. Dividing by a positive constant keeps the order.", type: "conceptual" } },
] };

test("valid lesson passes; over-limit diagram dropped, card kept; nulls removed", () => {
  const { cards, problems } = checkLesson(good);
  assert.deepEqual(problems, []);
  assert.equal(cards.length, 4);
  assert.equal(cards[1].diagram?.type, "loop");
  assert.equal(cards[2].diagram, undefined);
  assert.equal("plain" in cards[0], false);
});

test("hard limits are reported", () => {
  const long = { kind: "hook", title: "t", body: "word ".repeat(41) };
  const { problems } = checkLesson({ cards: [long, { kind: "intuition", title: "t", body: "b" }] });
  assert.ok(problems.some((p) => p.includes("over 40 words")));
  assert.ok(problems.some((p) => p.includes("4-6 cards")));
  assert.ok(problems.some((p) => p.includes("check card")));
});
