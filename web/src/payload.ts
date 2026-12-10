import { z } from "zod";
import { isWorkspacePayload, type PanelPayload } from "../../shared/types.ts";
import { DEMO_LABEL } from "../../shared/demo.ts";
// Validate the shapes consumed by the merged views before routing host messages.
const paper = z.object({ id:z.string(), title:z.string(), year:z.number(), citedBy:z.number(), url:z.string(), inSnapshot:z.boolean() }).passthrough();
const level = z.number().int().min(0).max(5);
// MicroCard (AGENTS.md §5 / docs/product-reference.md). `diagram` is checked loosely here: the cards view drops a bad one, never the card.
const card = z.object({
  kind:z.enum(["hook","intuition","example","definition","notice","derivation","algorithm","misconception","check","connect"]),
  title:z.string(), body:z.string(), plain:z.string().optional(), math:z.string().optional(),
  diagram:z.object({type:z.string()}).passthrough().optional(), caption:z.string().optional(),
  question:z.object({n:z.number(),ask:z.string(),answer:z.string(),type:z.enum(["conceptual","computational","derivation","reflective"])}).optional(),
});
const traceLevels = z.object({ byId:z.record(z.string(), level), focus:z.string().optional(), due:z.array(z.string()) });
const research = z.discriminatedUnion("view", [
  z.object({view:z.literal("trace"),lineage:z.object({seed:z.string(),nodes:z.array(paper).min(1),edges:z.array(z.object({from:z.string(),to:z.string(),weight:z.number()})),mainLine:z.array(z.string()),oldestYear:z.number(),stoppedBecause:z.enum(["no-references","year-floor","max-depth","max-nodes"]),generatedAt:z.string(),forward:z.array(paper).optional()}).passthrough(),levels:traceLevels.optional()}),
  z.object({view:z.literal("cards"),lesson:z.object({paper,cards:z.array(card).min(1),model:z.string(),cached:z.boolean()})}),
  z.object({view:z.literal("roadmap"),roadmap:z.object({goal:z.string(),stages:z.array(z.object({label:z.string(),branch:z.string(),papers:z.array(paper)}))})}),
  z.object({view:z.literal("path"),path:z.object({pathId:z.string(),title:z.string(),goal:z.string(),branches:z.array(z.string()),items:z.array(z.object({paper,status:z.enum(["todo","learning","done"]),addedAt:z.string(),level,checks:z.array(z.object({at:z.string(),level,evidence:z.string()})),due:z.string().optional()})),updatedAt:z.string(),targetLevel:z.union([z.literal(4),z.literal(5)]),overall:z.number().min(0).max(1)})}),
  z.object({view:z.literal("tree"),highlight:z.array(z.string()).optional(),pathId:z.string().optional()}),
]);
export function parsePanelPayload(value: unknown): PanelPayload {
  if (isWorkspacePayload(value)) return value;
  if (!research.safeParse(value).success) throw new Error("Unsupported workspace payload.");
  if (value && typeof value === "object" && "demo" in value && value.demo !== undefined &&
      !z.strictObject({source:z.literal("bundled-fixture"),label:z.literal(DEMO_LABEL)}).safeParse(value.demo).success) {
    throw new Error("Unsupported demo metadata.");
  }
  // Keep upstream optional metadata while validating the fields used for rendering.
  return value as PanelPayload;
}
