import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileStore } from "../src/node_store.ts";

test("file store survives a restart and honours expiry", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "banyan-")), "store.json");
  const a = fileStore(path);
  await a.put("keep", "1");
  await a.put("gone", "2", { expirationTtl: -1 });
  const b = fileStore(path); // new process, same file
  assert.equal(await b.get("keep"), "1");
  assert.equal(await b.get("gone"), null);
});
