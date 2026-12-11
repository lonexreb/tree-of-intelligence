import test from "node:test";
import assert from "node:assert/strict";
import { ADAM_READING, ADAM_CARDS, ADAM_VIDEO_PROMPT, ADAM_REVISION, ADAM_PAPER_ID, adamLesson } from "../src/adam_lesson.ts";
import { checkLesson, diagramSchema } from "../src/cards.ts";
import { Papers, memoryStore } from "../src/papers.ts";
import { parsePanelPayload } from "../../web/src/payload.ts";

test("Adam lesson has versioned page citations, distinct supplement sources and valid diagrams", async () => {
  assert.equal(ADAM_READING.language, "en");
  assert.doesNotMatch(JSON.stringify([ADAM_READING, ADAM_CARDS, ADAM_VIDEO_PROMPT]), /[\p{Script=Han}]/u);
  const ids = new Set(ADAM_READING.sources.map(s => s.id));
  for (const chapter of ADAM_READING.chapters) {
    assert.ok(chapter.sourceIds.length > 0);
    for (const id of chapter.sourceIds) assert.ok(ids.has(id));
    assert.ok(diagramSchema.safeParse(chapter.diagram).success, chapter.id);
  }
  for (const source of ADAM_READING.sources.filter(s => s.page)) {
    assert.ok(source.page! >= 1 && source.page! <= 15);
    assert.equal(new URL(source.url).hash, `#page=${source.page}`);
    assert.ok(source.url.includes("1412.6980v9"));
  }
  assert.ok(ADAM_READING.chapters.some(c => c.kind === "worked-example"));
  assert.ok(ADAM_READING.chapters.find(c => c.id === "theory")?.sourceIds.includes("later"));
  assert.deepEqual(checkLesson({cards:ADAM_CARDS}).problems, []);
  assert.ok(ADAM_VIDEO_PROMPT.length < 10000);
  assert.ok(ADAM_VIDEO_PROMPT.includes("ORIGINAL TEACHING EXAMPLE, NOT A PAPER EXPERIMENT"));
  const paper = (await new Papers(memoryStore()).works([ADAM_PAPER_ID])).get(ADAM_PAPER_ID)!.paper;
  const lesson = adamLesson(paper, {status:"unavailable",message:"Not configured",revision:ADAM_REVISION});
  assert.equal(parsePanelPayload({view:"cards",lesson}).view,"cards");
  assert.throws(() => adamLesson({...paper,id:"W1"},lesson.video!));
});
