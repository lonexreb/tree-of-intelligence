import { z } from "zod";
import { isWorkspacePayload, type LessonVideo, type PanelPayload } from "../../shared/types.ts";
import { DEMO_LABEL } from "../../shared/demo.ts";
// Validate the shapes consumed by the merged views before routing host messages.
const paper = z.object({ id:z.string(), title:z.string(), year:z.number(), citedBy:z.number(), url:z.string(), inSnapshot:z.boolean() }).passthrough();
const level = z.number().int().min(0).max(5);
const httpsUrl = z.string().url().refine(value => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.port;
}, "Expected a public HTTPS URL");
const videoUrl = httpsUrl.refine(value => {
  const host = new URL(value).hostname;
  return ["resource.heygen.ai", "resource2.heygen.ai", "resource3.heygen.ai", "files.heygen.ai", "cdn.heygen.ai", "assets.heygen.ai"].includes(host);
}, "Expected a HeyGen video URL");
const videoPageUrl = httpsUrl.refine(value => new URL(value).hostname === "app.heygen.com", "Expected a HeyGen page URL");
const lessonVideo = z.strictObject({
  status: z.enum(["unavailable", "idle", "queued", "processing", "ready", "failed", "unknown"]),
  message: z.string().min(1), revision: z.string().min(1),
  url: videoUrl.optional(), pageUrl: videoPageUrl.optional(), videoId: z.string().min(1).optional(), sessionId: z.string().min(1).optional(),
}).refine(video => video.status !== "ready" || !!(video.url || video.pageUrl), "A ready video requires a playback link");
export function parseLessonVideo(value: unknown): LessonVideo {
  const parsed = lessonVideo.safeParse(value);
  if (!parsed.success) throw new Error("Unsupported video status response.");
  return parsed.data;
}
// Reading diagrams are rendered directly: validate every field and bounded collection.
const label = z.string().min(1).max(160);
const diagram = z.discriminatedUnion("type", [
  z.object({type:z.literal("loop"),a:label,b:label,arrows:z.array(z.object({label,dir:z.enum(["a->b","b->a"])})).min(1).max(3)}),
  z.object({type:z.literal("grid"),rows:z.number().int().min(1).max(5),cols:z.number().int().min(1).max(5),cells:z.array(z.object({r:z.number().int().min(0).max(4),c:z.number().int().min(0).max(4),label:label.optional(),kind:z.enum(["start","goal","bad","wall","new"]).optional()})).max(7).optional(),arrows:z.array(z.object({r:z.number().int().min(0).max(4),c:z.number().int().min(0).max(4),dir:z.enum(["u","d","l","r"])})).max(25).optional()}),
  z.object({type:z.literal("graph"),nodes:z.array(z.object({id:label,label})).min(1).max(6),edges:z.array(z.object({from:label,to:label,label:label.optional()})).max(7)}),
  z.object({type:z.literal("cycle"),steps:z.array(label).min(2).max(4)}),
  z.object({type:z.literal("table"),head:z.array(label).min(1).max(4),rows:z.array(z.array(z.string()).max(4)).min(1).max(4),highlight:z.tuple([z.number().int().min(0),z.number().int().min(0)]).optional()}),
  z.object({type:z.literal("curve"),points:z.array(z.number().finite()).min(2).max(40),label}),
  z.object({type:z.literal("steps"),lines:z.array(z.object({expr:label,why:label})).min(1).max(6)}),
]);
const reading = z.strictObject({
  revision:z.string().min(1),language:z.literal("en"),sourceUrl:httpsUrl,sourceVersion:z.string().min(1),provenance:z.string().min(1),
  sources:z.array(z.strictObject({id:label,label,url:httpsUrl,page:z.number().int().min(1).optional(),section:label})).min(1),
  chapters:z.array(z.strictObject({id:label,title:label,question:label,explanation:z.string().min(1),diagram,caption:z.string().min(1),sourceIds:z.array(label).min(1),kind:z.enum(["paper","worked-example","critical-reading"])})).min(1),
}).refine(value => {
  const ids = new Set(value.sources.map(source => source.id));
  return ids.size === value.sources.length && new Set(value.chapters.map(chapter => chapter.id)).size === value.chapters.length && value.chapters.every(chapter => chapter.sourceIds.every(id => ids.has(id)));
}, "Unknown or duplicated reading source/chapter");
// MicroCard (AGENTS.md §5 / docs/product-reference.md). `diagram` is checked loosely here: the cards view drops a bad one, never the card.
const card = z.object({
  kind:z.enum(["hook","intuition","example","definition","notice","derivation","algorithm","misconception","check","connect"]),
  title:z.string(), body:z.string(), plain:z.string().optional(), math:z.string().optional(),
  diagram:z.object({type:z.string()}).passthrough().optional(), caption:z.string().optional(),
  question:z.object({n:z.number(),ask:z.string(),answer:z.string(),type:z.enum(["conceptual","computational","derivation","reflective"])}).optional(),
});
const traceLevels = z.object({ byId:z.record(z.string(), level), focus:z.string().optional(), due:z.array(z.string()) });
const research = z.discriminatedUnion("view", [
  z.object({view:z.literal("trace"),lineage:z.object({seed:z.string(),nodes:z.array(paper).min(1),edges:z.array(z.object({from:z.string(),to:z.string(),weight:z.number().finite().min(0).max(1),occurrences:z.number().int().positive().optional(),tied:z.boolean().optional(),evidence:z.object({sourceUrl:httpsUrl,sourceVersion:z.string().min(1),locators:z.array(z.string().min(1)).min(1)}).optional()})),mainLine:z.array(z.string()),oldestYear:z.number(),stoppedBecause:z.enum(["no-references","year-floor","max-depth","max-nodes","missing-evidence","partial-evidence","cycle","out-of-corpus"]),rankingBasis:z.enum(["in-paper-occurrences","global-citations"]).optional(),rankingScope:z.literal("matched-current-corpus").optional(),yearFloor:z.number().int().optional(),stopPaperId:z.string().optional(),evidenceSummary:z.array(z.object({paperId:z.string(),matchedReferences:z.number().int().min(0),excludedReferences:z.number().int().min(0),excludedMaxCount:z.number().int().min(0).optional(),sourceUrl:httpsUrl,sourceVersion:z.string().min(1)})).optional(),generatedAt:z.string(),forward:z.array(paper).optional()}).passthrough(),levels:traceLevels.optional()}),
  z.object({view:z.literal("cards"),lesson:z.object({paper,cards:z.array(card).min(1),model:z.string(),cached:z.boolean(),reading:reading.optional(),video:lessonVideo.optional()}).refine(value => !value.video || (value.reading && value.video.revision === value.reading.revision), "Video does not match reading revision")}),
  z.object({view:z.literal("roadmap"),roadmap:z.object({goal:z.string(),stages:z.array(z.object({label:z.string(),branch:z.string(),papers:z.array(paper)}))})}),
  z.object({view:z.literal("path"),path:z.object({pathId:z.string(),title:z.string(),goal:z.string(),branches:z.array(z.string()),items:z.array(z.object({paper,status:z.enum(["todo","learning","done"]),addedAt:z.string(),level,checks:z.array(z.object({at:z.string(),level,evidence:z.string()})),due:z.string().optional()})),updatedAt:z.string(),targetLevel:z.union([z.literal(4),z.literal(5)]),overall:z.number().min(0).max(1)})}),
  z.object({view:z.literal("tree"),highlight:z.array(z.string()).optional(),pathId:z.string().optional()}),
]);
export function parsePanelPayload(value: unknown): PanelPayload {
  if (isWorkspacePayload(value)) return value;
  const parsed = research.safeParse(value);
  if (!parsed.success) throw new Error("Unsupported workspace payload.");
  if (parsed.data.view === "trace") {
    const lineage = parsed.data.lineage;
    const ids = new Set(lineage.nodes.map(node => node.id));
    if (!ids.has(lineage.seed) || lineage.mainLine.some(id => !ids.has(id)) ||
        lineage.edges.some(edge => !ids.has(edge.from) || !ids.has(edge.to)) ||
        (lineage.rankingBasis === "in-paper-occurrences" && lineage.edges.some(edge =>
          !edge.occurrences || !edge.evidence || edge.evidence.locators.length !== edge.occurrences ||
          new Set(edge.evidence.locators).size !== edge.occurrences))) throw new Error("Unsupported lineage evidence.");
  }
  if (value && typeof value === "object" && "demo" in value && value.demo !== undefined &&
      !z.strictObject({source:z.literal("bundled-fixture"),label:z.literal(DEMO_LABEL)}).safeParse(value.demo).success) {
    throw new Error("Unsupported demo metadata.");
  }
  // Keep upstream optional metadata while validating the fields used for rendering.
  return value as PanelPayload;
}
