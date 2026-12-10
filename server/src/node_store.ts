// Local Node only (Codex / desktop stdio plugin): a JSON file so study paths and the learner profile survive restarts.
// ponytail: whole-file rewrite per put, fine for one local learner; the Worker uses KV.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import type { Store } from "./papers.ts";

export const defaultStorePath = () => process.env.BANYAN_STORE ?? join(homedir(), ".banyan-tree", "store.json");

export function fileStore(path = defaultStorePath()): Store {
  let data: Record<string, { v: string; exp?: number }> = {};
  try { data = JSON.parse(readFileSync(path, "utf8")); } catch { /* first run */ }
  const save = () => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(data)); };
  return {
    get: async (k) => { const e = data[k]; return e && (!e.exp || e.exp > Date.now()) ? e.v : null; },
    put: async (k, v, o) => { data[k] = { v, ...(o?.expirationTtl ? { exp: Date.now() + o.expirationTtl * 1000 } : {}) }; save(); },
  };
}
