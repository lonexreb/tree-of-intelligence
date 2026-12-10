import assert from "node:assert/strict";
import { growBanyan, toText } from "./tree.ts";

const a = growBanyan(7, 96, 28), b = growBanyan(7, 96, 28);
assert.equal(toText(a), toText(b), "same seed must render identically");
assert.notEqual(toText(a), toText(growBanyan(8, 96, 28)), "seed must matter");
assert.equal(a.limbs.length, 7);
assert.equal(a.roots.length, 7);
for (const l of a.limbs) assert.ok(l.tip.y < a.trunkTop, "limb tips sit in the canopy");
for (const r of a.roots) assert.ok(r.tip.y > a.groundRow, "root tips sit below ground");
assert.ok(a.cells.some((c) => c?.kind === "aerial"), "a banyan needs aerial roots");
console.log(toText(a));
console.log("ok");
