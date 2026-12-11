import { z } from "zod";
import type { CitationEvidence } from "../../shared/types.ts";
import pilot from "../../data/citation-pilot/evidence.json" with { type: "json" };

// Bundled, reproducible pilot only. Unknown works have no inferred counts.
const evidence = z.object({
  sourceUrl: z.string().url().refine(value => new URL(value).protocol === "https:"),
  sourceVersion: z.string().min(1), sha256: z.string().regex(/^[a-f0-9]{64}$/), parserVersion: z.string().min(1),
  coverage: z.enum(["complete", "partial"]),
  references: z.array(z.object({ id: z.string().regex(/^W\d+$/), count: z.number().int().min(0), locators: z.array(z.string().min(1)) })),
  excludedReferences: z.number().int().min(0),
  excludedMaxCount: z.number().int().min(0).optional(),
});
const records = z.record(z.string(), evidence).parse(pilot.works);
export function citationEvidenceFor(id: string): CitationEvidence | undefined {
  return records[id];
}
