import test from "node:test";
import assert from "node:assert/strict";
import { checkLesson, generateLesson } from "../src/cards.ts";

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

test("generateLesson retries once with feedback, then succeeds", async () => {
  const bodies: string[] = [];
  const replies = [{ cards: good.cards.slice(0, 2) }, good];
  const fetcher = (async (_u: any, init: any) => {
    bodies.push(init.body);
    const text = JSON.stringify(replies[bodies.length - 1]);
    return new Response(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text }] }] }));
  }) as typeof fetch;
  const cards = await generateLesson({ paper: { id: "W1", title: "T", year: 2017, citedBy: 1, url: "", inSnapshot: true }, refs: [], depth: "new" },
    { apiKey: "test", model: "m", skill: "SKILL", fetcher });
  assert.equal(cards.length, 4);
  assert.equal(bodies.length, 2);
  assert.match(JSON.parse(bodies[1]).input[1].content, /broke these rules/);
  assert.equal(JSON.parse(bodies[0]).text.format.strict, true);
});
