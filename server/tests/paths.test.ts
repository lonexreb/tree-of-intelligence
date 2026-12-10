import test from "node:test";
import assert from "node:assert/strict";
import { Learners } from "../src/paths.ts";
import { memoryStore } from "../src/papers.ts";

const paper = (id: string) => ({ id, title: id, year: 2017, citedBy: 1, url: "", inSnapshot: true });
let clock = Date.parse("2026-12-10T00:00:00Z");
const L = () => new Learners(memoryStore(), "u1", () => clock);

test("a raise needs two checks at that level; a failed review lowers at once", async () => {
  const l = L();
  let p = await l.save({ paper: paper("A"), attemptId: "1", level: 2, evidence: "followed the derivation" });
  assert.equal(p.items[0].level, 0);                       // one check: stored, not raised
  p = await l.save({ pathId: p.pathId, paper: paper("A"), attemptId: "2", level: 2, evidence: "explained it unprompted" });
  assert.equal(p.items[0].level, 2);                       // second check: earned
  assert.equal(p.items[0].status, "learning");
  assert.equal(p.items[0].due, "2026-12-11T00:00:00.000Z"); // +1 day at level ≤2
  p = await l.save({ pathId: p.pathId, paper: paper("A"), attemptId: "3", level: 1, evidence: "failed the review" });
  assert.equal(p.items[0].level, 1);
  assert.equal((await l.profile()).checks.wrong, 1);
});

test("idempotent by attemptId; level without evidence rejected; overall and status derive", async () => {
  const l = L();
  const a = await l.save({ paper: paper("A"), attemptId: "x" });
  const b = await l.save({ paper: paper("B"), attemptId: "x" });  // replay: not applied again
  assert.equal(b.items.length, 1);
  assert.equal(a.pathId, b.pathId);
  await assert.rejects(l.save({ pathId: a.pathId, paper: paper("A"), attemptId: "y", level: 3 }), /evidence/);
  for (const [n, id] of [["4", "A"], ["5", "A"]]) await l.save({ pathId: a.pathId, paper: paper(id), attemptId: n, level: 4, evidence: "did it alone" });
  const p = (await l.path())!;
  assert.equal(p.items[0].status, "done");
  assert.equal(p.overall, 1);                                // mean 4 / target 4
});

test("trace levels: focus skips due items; learner note carries misconceptions", async () => {
  const l = L();
  const p = await l.save({ paper: paper("A"), attemptId: "1", level: 1, evidence: "named it", misconception: "thinks attention is recurrent" });
  await l.save({ pathId: p.pathId, paper: paper("B"), attemptId: "2" });
  clock += 2 * 86400_000;                                    // A's review is now due
  const t = (await l.levelsFor(["A", "B", "C"]))!;
  assert.deepEqual(t.due, ["A"]);
  assert.equal(t.focus, "B");
  assert.deepEqual(Object.keys(t.byId).sort(), ["A", "B"]);
  assert.match(await l.note(["A"]), /thinks attention is recurrent/);
  await l.noteContext("Backend engineer, new to RL");
  assert.match(await l.note(), /Backend engineer/);
});
