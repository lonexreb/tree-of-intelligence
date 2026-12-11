import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { PANEL_URI } from "../../shared/types.ts";
import { WIDGET_HTML } from "./widget_html.ts";
import { getWorkspace } from "./workspace.ts";
import { getDemoView } from "./demo.ts";
import { DEMO_VIEWS, DEMO_VIEW_LABELS, DEMO_LABEL } from "../../shared/demo.ts";

import { Papers, memoryStore, type Store } from "./papers.ts";
import { trace, rankedRefs } from "./lineage.ts";
import { cardSchema, checkLesson, lessonBrief, type Depth } from "./cards.ts";
import BRUNO_SKILL from "../../plugin/skills/bruno-micro-lesson/SKILL.md";
import { Learners } from "./paths.ts";
import { whatsNew, DEFAULT_BRANCHES } from "./arxiv.ts";
import type { Branch } from "../../shared/types.ts";
import { ADAM_PAPER_ID, ADAM_REVISION, ADAM_SOURCE_URL, ADAM_VIDEO_PROMPT, adamLesson } from "./adam_lesson.ts";
import { LessonVideoService } from "./lesson_video.ts";

// ChatGPT caches HTML by resource URI. Keep the original entrypoint alias stable,
// while every changed demo UI gets a deterministic new cache key.
const demoPanelUri = `${PANEL_URI}/demo-${createHash("sha256").update(WIDGET_HTML).digest("hex").slice(0, 12)}`;
const lessonPanelUri = `${PANEL_URI}/lesson-${createHash("sha256").update(WIDGET_HTML).digest("hex").slice(0, 12)}`;
const tracePanelUri = `${PANEL_URI}/trace-${createHash("sha256").update(WIDGET_HTML).digest("hex").slice(0, 12)}`;

/** What a server instance needs; the Worker passes KV + secrets, local Node gets in-memory defaults. */
export interface Deps { store: Store; openalexKey?: string; userId?: string; resourceMetadataUrl?: string; heygenKey?: string; allowVideoGeneration?: boolean }
const localStore = memoryStore();
const env = (k: string) => (globalThis as any).process?.env?.[k] as string | undefined;

export function createServer(deps: Deps = { store: localStore, openalexKey: env("OPENALEX_API_KEY"), userId: env("BANYAN_LOCAL_USER") }) {
  const server = new McpServer({ name: "tree-of-intelligence", version: "0.3.0" });
  const papers = new Papers(deps.store, deps.openalexKey);
  const videos = new LessonVideoService({ store: deps.store, revision: ADAM_REVISION, sourceUrl: ADAM_SOURCE_URL, prompt: ADAM_VIDEO_PROMPT, apiKey: deps.heygenKey });
  const videoState = async () => {
    const state = await videos.read();
    if (state.status === "idle" && !deps.allowVideoGeneration) return { ...state, status: "unavailable" as const, message: "The video lesson has not been published. Explore the reading and diagrams below." };
    return state;
  };
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const result = async () => ({
    content: [{ type: "text" as const, text: "Tree of Intelligence workspace is ready. No research content has been added." }],
    structuredContent: { ...await getWorkspace() },
  });
  server.registerTool("open_research_panel", {
    title: "Tree of Intelligence",
    description: "Open the Tree of Intelligence research workspace. The starter workspace is empty.",
    inputSchema: z.strictObject({}), annotations: readOnly,
    _meta: { ui: { resourceUri: PANEL_URI }, "openai/ui": { entrypoints: [{ type: "thread" }] } },
  }, result);
  server.registerTool("get_workspace", {
    title: "Refresh workspace", description: "Read the current workspace payload.",
    inputSchema: z.strictObject({}), annotations: readOnly,
  }, result);
  server.registerTool("open_demo_view", {
    title: "Open research demo view",
    description: "Open or switch the Tree of Intelligence side panel to a labeled, fixed sample view. Use for requests to show the knowledge tree / ASCII animation (trace), learning cards (cards), a learning roadmap (roadmap), study progress / skill map (path), or paper browser / search UI (tree). These are bundled demos, not live analysis or the user's saved progress. The tree view is a search shell; search and saving are not connected. No paper/topic argument: samples cannot analyze arbitrary papers.",
    inputSchema: z.strictObject({ view: z.enum(DEMO_VIEWS).describe("trace = animated ASCII knowledge tree; cards = sample lesson; roadmap = sample learning roadmap; path = sample study progress; tree = paper browser shell") }),
    annotations: readOnly,
    _meta: { ui: { resourceUri: demoPanelUri } },
  }, async ({ view }) => ({
    content: [{ type: "text" as const, text: `${DEMO_LABEL}. Opened ${DEMO_VIEW_LABELS[view]}. These fixed samples do not represent live research or your saved progress. Search, saving and research actions are not connected.` }],
    structuredContent: { ...getDemoView(view) },
  }));
  for (const [name, uri] of [["research-panel", PANEL_URI], ["research-demo-panel", demoPanelUri], ["research-lesson-panel", lessonPanelUri], ["research-trace-panel", tracePanelUri]]) {
    server.registerResource(name, uri, { mimeType: "text/html;profile=mcp-app" }, async () => ({
      contents: [{ uri, mimeType: "text/html;profile=mcp-app", text: WIDGET_HTML,
        _meta: {
          ui: { csp: { connectDomains: [], resourceDomains: ["https://resource.heygen.ai", "https://resource2.heygen.ai", "https://resource3.heygen.ai", "https://files.heygen.ai", "https://cdn.heygen.ai", "https://assets.heygen.ai"] } },
          "openai/ui": { availableDisplayModes: ["fullscreen"], preferredDisplayMode: "fullscreen" },
        },
      }],
    }));
  }
  // Research tools. Signed-out users may call these (noauth); signed-in users get their levels too.
  const open = { securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["paths"] }] };
  const fail = (text: string) => ({ isError: true, content: [{ type: "text" as const, text }] });
  const learners = deps.userId ? new Learners(deps.store, deps.userId) : null;
  const signedIn = { securitySchemes: [{ type: "oauth2", scopes: ["paths"] }] };
  // No token: ChatGPT shows its sign-in prompt when it sees this challenge (OpenAI auth docs).
  const needSignIn = () => ({
    isError: true, content: [{ type: "text" as const, text: "Authentication required: sign in with GitHub to save progress." }],
    _meta: { "mcp/www_authenticate": [`Bearer resource_metadata="${deps.resourceMetadataUrl ?? ""}", error="insufficient_scope", error_description="Sign in to save your study path"`] },
  });
  const withNote = async (text: string, ids: string[] = []) => { const n = learners ? await learners.note(ids) : ""; return n ? `${text}\n${n}` : text; };
  const learnerContext = z.string().max(300).optional()
    .describe("Optional. One or two lines you already know about this learner (background, goal, pace) from the conversation or memory. Never include private details.");

  server.registerTool("search_papers", {
    title: "Search papers",
    description: "Use this when the user wants to find an AI paper by title, topic, arXiv id or DOI. Returns up to 10 papers, most-cited first.",
    inputSchema: z.strictObject({ query: z.string().min(1), limit: z.number().int().min(1).max(10).optional() }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    _meta: open,
  }, async ({ query, limit }) => {
    try {
      const found = await papers.search(query, limit ?? 5);
      return {
        content: [{ type: "text" as const, text: found.length ? found.map((p) => `${p.title} (${p.year}) id=${p.id}`).join("\n") : "No papers found. Try the arXiv id." }],
        structuredContent: { papers: found },
      };
    } catch (e) { console.error("[search_papers]", e); return fail("Paper search is unavailable right now. Try again shortly."); }
  });

  server.registerTool("trace_lineage", {
    title: "Trace lineage",
    description: "Trace an AI paper using verified counts of citation mentions within each paper. Shows the top three references matched to the current corpus at each step and follows only the strongest. Stops explicitly when full-text evidence is unavailable; never substitutes global citation counts. Current full-text coverage is a small pilot, not all 5,000 target works.",
    inputSchema: z.strictObject({ paper: z.string().min(1).describe("Title, arXiv id, DOI or OpenAlex id"), depth: z.number().int().min(1).max(100).optional(), learnerContext }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    _meta: { ...open, ui: { resourceUri: tracePanelUri }, "openai/toolInvocation/invoking": "Tracing roots…", "openai/toolInvocation/invoked": "Roots traced." },
  }, async ({ paper, depth, learnerContext: note }) => {
    await learners?.noteContext(note);
    let seed;
    try { seed = await papers.resolve(paper); } catch (e) { console.error("[trace_lineage] resolve", e); return fail("Paper lookup is unavailable right now. Try again shortly."); }
    if (!seed) return fail(`No paper matched "${paper}". Try its arXiv id or exact title.`);
    try {
      const lineage = await trace(papers, seed, { beam: 3, fullDepth: 0, maxDepth: depth ?? 100, maxNodes: 301, yearFloor: 1760 });
      const byId = new Map(lineage.nodes.map((p) => [p.id, p]));
      const oldest = byId.get(lineage.mainLine[lineage.mainLine.length - 1])!;
      const why = { "no-references": "the verified source has no eligible cited references", "year-floor": "it reached the 1760 boundary", "max-depth": "it reached the depth limit (partial trace)", "max-nodes": "it reached the node limit (partial trace)", "missing-evidence": "within-paper citation evidence is unavailable for the next expansion", "partial-evidence": "citation evidence is incomplete or ambiguous", "cycle": "the strongest continuation would revisit a paper", "out-of-corpus": "a corpus or identity gap prevents choosing the strongest dated reference" }[lineage.stoppedBecause];
      return {
        content: [{ type: "text" as const, text: await withNote(`Traced "${seed.paper.title}" (${seed.paper.year}) back to "${oldest.title}" (${oldest.year}) across ${lineage.nodes.length} papers, ranked by mentions within each citing paper among references matched to the current corpus. Shows three per step and follows one strongest path; equal counts use year then ID. Stopped because ${why}. This pilot does not establish a complete 5,000-paper corpus or a path reaching 1760.`, lineage.mainLine) }],
        structuredContent: { view: "trace", lineage, ...(learners ? { levels: await learners.levelsFor(lineage.nodes.map((n) => n.id)) } : {}) },
      };
    } catch (e) { console.error("[trace_lineage]", e); return fail("The trace failed partway. Try again, or trace one of its references."); }
  });

  // Adam has a curated full-paper lesson. Other cards are written by the host model from a brief, then rendered by show_lesson; neither route needs an OpenAI key.
  server.registerTool("get_micro_lesson", {
    title: "Prepare a lesson",
    description: "Use this when the user wants to learn a paper or one of its roots. For Adam, opens the fixed English full-paper reading, source-linked diagrams, interactive worked example and video status directly. For other papers, returns the paper brief and Bruno rules: write 4-6 cards yourself, then call show_lesson to display them. Cards introduce ideas; only your follow-up questions should move the learner's level.",
    inputSchema: z.strictObject({ paperId: z.string().regex(/^W\d+$/).describe("OpenAlex id from search_papers or trace_lineage"), level: z.enum(["new", "some", "expert"]).optional(), learnerContext }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    _meta: { ...open, ui: { resourceUri: lessonPanelUri }, "openai/toolInvocation/invoking": "Preparing lesson…", "openai/toolInvocation/invoked": "Lesson ready." },
  }, async ({ paperId, level, learnerContext: note }) => {
    const depth: Depth = level ?? "some";
    await learners?.noteContext(note);
    const profile = learners ? await learners.profile() : null;
    const mis = profile?.misconceptions.filter((m) => m.paperId === paperId).map((m) => m.text) ?? [];
    try {
      const work = (await papers.works([paperId])).get(paperId);
      if (!work) return fail(`Unknown paper ${paperId}. Use search_papers to find its id.`);
      if (paperId === ADAM_PAPER_ID) return {
        content: [{ type: "text" as const, text: "Opened the curated Adam v9 full-paper reading, source-linked diagrams and English video lesson status. Includes original worked examples and separately attributed supplementary research. Video generation/playback is only available when its displayed status says so. The six introduction cards are fixed for this pilot; they do not adapt to learner level. Keep the check answer hidden until the learner tries." }],
        structuredContent: { view: "cards", lesson: adamLesson(work.paper, await videoState()) },
      };
      const [abstract, refs] = await Promise.all([papers.abstract(paperId).catch(() => undefined), rankedRefs(papers, work).then((r) => r.slice(0, 3))]);
      const brief = lessonBrief({ paper: work.paper, abstract, refs, depth, learnerNote: profile?.background ?? note, misconceptions: mis });
      return { content: [{ type: "text" as const, text: `${brief}\n\n--- Micro-lesson rules ---\n${BRUNO_SKILL}` }] };
    } catch (e) { console.error("[get_micro_lesson]", e); return fail("Could not load this paper right now. Try again shortly."); }
  });

  server.registerTool("show_lesson", {
    title: "Show lesson cards",
    description: "Use this right after get_micro_lesson to display the 4-6 cards you wrote. The server checks the Bruno limits (hook first, at most 40 words per body, one check card with question n=1); if it reports problems, fix them and call again.",
    inputSchema: z.strictObject({ paperId: z.string().regex(/^W\d+$/), cards: z.array(cardSchema).min(1).max(8) }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ...open, ui: { resourceUri: lessonPanelUri }, "openai/toolInvocation/invoking": "Laying out cards…", "openai/toolInvocation/invoked": "Cards ready." },
  }, async ({ paperId, cards: raw }) => {
    const { cards, problems } = checkLesson({ cards: raw });
    if (problems.length) return fail(`Fix these and call show_lesson again: ${problems.join("; ")}`);
    const work = (await papers.works([paperId])).get(paperId);
    if (!work) return fail(`Unknown paper ${paperId}.`);
    const check = cards.find((c) => c.question);
    return {
      content: [{ type: "text" as const, text: await withNote(`Showing ${cards.length} cards on "${work.paper.title}". ${check ? `Question ${check.question!.n} is on screen: let the learner try before you reveal the answer.` : ""}`, [paperId]) }],
      structuredContent: { view: "cards", lesson: { ...(paperId === ADAM_PAPER_ID ? adamLesson(work.paper, await videoState()) : { paper: work.paper }), cards, model: "host", cached: false } },
    };
  });

  server.registerTool("start_lesson_video", {
    title: "Prepare paper video lesson",
    description: "Prepare the versioned Adam video requested by Teach me, reusing its existing job. May incur HeyGen charges for the first generation. Only the signed-in local Node runtime may submit; shared Worker deployments serve operator-published videos. Other papers are not yet supported.",
    inputSchema: z.strictObject({ paperId: z.literal(ADAM_PAPER_ID) }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    _meta: { ...signedIn, ui: { resourceUri: lessonPanelUri } },
  }, async () => {
    if (!deps.userId) return needSignIn();
    if (!deps.allowVideoGeneration) return fail("This service plays published videos. An operator must generate and attach the Adam sample first.");
    try {
      const work = (await papers.works([ADAM_PAPER_ID])).get(ADAM_PAPER_ID)!;
      const video = await videos.start();
      return { content: [{ type: "text" as const, text: video.message }], structuredContent: { view: "cards", lesson: adamLesson(work.paper, video) } };
    } catch { return fail("The video job could not be saved or read. Check service status before submitting again."); }
  });
  server.registerTool("get_lesson_video", {
    title: "Check paper video status",
    description: "Check the existing Adam video job or playback URL. Never starts or retries video generation.",
    inputSchema: z.strictObject({ paperId: z.literal(ADAM_PAPER_ID) }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    _meta: open,
  }, async () => {
    try { const video = await videos.poll(); return { content: [{ type: "text" as const, text: video.message }], structuredContent: { video } }; }
    catch { return fail("Video status could not be read. Check again later; no new video was generated."); }
  });

  const level = z.number().int().min(0).max(5);
  server.registerTool("save_to_path", {
    title: "Save to study path",
    description: "Use this to add a paper to the learner's study path, or to record a level check after the learner answered a question. A level (0-5) needs one line of evidence quoting what the learner actually showed. A raise only sticks after two checks at that level; a failed review lowers it. Pass a misconception when the learner revealed one. Requires sign-in.",
    inputSchema: z.strictObject({
      paperId: z.string().regex(/^W\d+$/), attemptId: z.string().min(1).max(80).describe("Unique per attempt; a retry with the same id is not applied twice"),
      pathId: z.string().max(40).optional(), level: level.optional(), evidence: z.string().max(200).optional(),
      misconception: z.string().max(160).optional(), targetLevel: z.union([z.literal(4), z.literal(5)]).optional(), title: z.string().max(80).optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: signedIn,
  }, async (i) => {
    if (!learners) return needSignIn();
    try {
      const work = (await papers.works([i.paperId])).get(i.paperId);
      if (!work) return fail(`Unknown paper ${i.paperId}. Use search_papers to find its id.`);
      const path = await learners.save({ ...i, paper: work.paper } as any);
      const item = path.items.find((x) => x.paper.id === i.paperId)!;
      const raised = i.level !== undefined && item.level === i.level;
      return {
        content: [{ type: "text" as const, text: `Saved to path ${path.pathId}. "${work.paper.title}" is at ${item.level}/5${i.level !== undefined && !raised ? ` (check at ${i.level} recorded; it needs another independent check to stick)` : ""}. Overall ${Math.round(path.overall * 100)}%.` }],
        structuredContent: { path },
      };
    } catch (e) { return fail(e instanceof Error ? e.message : "Could not save."); }
  });

  server.registerTool("get_study_path", {
    title: "Show study path",
    description: "Use this when the learner asks for progress, wants to resume, or before choosing the next question. Draws their skill map; items due for review come first: re-test those before teaching new material. Requires sign-in.",
    inputSchema: z.strictObject({ pathId: z.string().max(40).optional(), learnerContext }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ...signedIn, ui: { resourceUri: PANEL_URI } },
  }, async ({ pathId, learnerContext: note }) => {
    if (!learners) return needSignIn();
    await learners.noteContext(note);
    const path = await learners.path(pathId);
    if (!path) return fail(pathId ? `No study path "${pathId}".` : "No study path yet. Save a paper with save_to_path first.");
    const now = Date.now();
    const due = path.items.filter((x) => x.due && Date.parse(x.due) <= now).map((x) => x.paper.title);
    return {
      content: [{ type: "text" as const, text: await withNote(`Path ${path.pathId} "${path.title}": ${Math.round(path.overall * 100)}% toward ${path.targetLevel}/5.${due.length ? ` Due for review: ${due.join("; ")}.` : ""}`, path.items.map((x) => x.paper.id)) }],
      structuredContent: { view: "path", path },
    };
  });

  server.registerTool("log_interaction", {
    title: "Log card interaction",
    description: "Widget-only: records card opens, early reveals and check answers to adapt future lessons.",
    inputSchema: z.strictObject({ attemptId: z.string().min(1).max(80), paperId: z.string().regex(/^W\d+$/), event: z.enum(["card_open", "reveal_early", "check_answer"]), correct: z.boolean().optional() }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ...signedIn, ui: { visibility: ["app"] } },
  }, async ({ attemptId, event, correct }) => {
    if (!learners) return needSignIn();
    await learners.log(attemptId, event, correct);
    return { content: [{ type: "text" as const, text: "ok" }], structuredContent: { ok: true } };
  });

  const BRANCHES = ["foundations", "linear-algebra", "probability", "optimization", "nlp-pre-transformer", "attention-transformers", "pretraining", "midtraining", "post-training-alignment", "rl", "reasoning", "serving-inference", "vision", "other"] as const;
  server.registerTool("whats_new", {
    title: "What's new",
    description: "Use this when the learner asks what is new on their branch or in an area of AI. Returns up to 5 recent arXiv papers, each with a one-line reason. If no branches are given, uses the signed-in learner's study-path branches.",
    inputSchema: z.strictObject({ branches: z.array(z.enum(BRANCHES)).max(4).optional(), days: z.number().int().min(1).max(14).optional() }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    _meta: open,
  }, async ({ branches, days }) => {
    let use = branches as Branch[] | undefined;
    if (!use?.length && learners) use = [...new Set((await Promise.all((await learners.pathIds()).map((id) => learners.path(id)))).flatMap((p) => p?.branches ?? []))].slice(0, 4);
    if (!use?.length) use = DEFAULT_BRANCHES;
    try {
      const papers = await whatsNew(deps.store, use, days ?? 7);
      return {
        content: [{ type: "text" as const, text: papers.length ? papers.map((p) => `${p.title} (arXiv ${p.arxivId}). ${p.why}`).join("\n") : `Nothing new in the last ${days ?? 7} days on: ${use.join(", ")}.` }],
        structuredContent: { papers },
      };
    } catch (e) { console.error("[whats_new]", e); return fail("arXiv is not answering right now. Try again in a minute."); }
  });

  // Goal words → branch; title matching is only the fallback ("post-training" would otherwise hit "Pre-training" titles).
  const GOAL_WORDS: Partial<Record<Branch, RegExp>> = {
    "rl": /\brl\b|reinforcement|policy|reward/, "post-training-alignment": /post-?training|rlhf|dpo|alignment|preference/,
    "reasoning": /reason|chain[- ]of[- ]thought/, "attention-transformers": /attention|transformer/, "pretraining": /\bpre-?training|language model|llm/,
    "midtraining": /mid-?training/, "serving-inference": /serving|inference|quantiz|speculative/, "vision": /vision|image|diffusion/,
    "optimization": /optimi[sz]|adam|sgd/, "probability": /bayes|probab|variational/, "nlp-pre-transformer": /word2vec|embedding|seq2seq|translation/,
  };
  // Roots → canopy: the order stages are taught in.
  const ORDER: Branch[] = ["foundations", "linear-algebra", "probability", "optimization", "nlp-pre-transformer", "vision", "attention-transformers", "pretraining", "midtraining", "rl", "post-training-alignment", "reasoning", "serving-inference"];
  server.registerTool("build_roadmap", {
    title: "Build a roadmap",
    description: "Use this when the learner names a goal (e.g. 'post-training RL') rather than one paper. Returns 3-6 stages from roots to canopy, each with 3-6 of the most-cited papers on that branch. Use the stage papers as the tutor's subskills.",
    inputSchema: z.strictObject({ goal: z.string().min(2).max(120), branches: z.array(z.enum(BRANCHES)).max(6).optional(), learnerContext }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ...open, ui: { resourceUri: PANEL_URI }, "openai/toolInvocation/invoking": "Planting a roadmap…", "openai/toolInvocation/invoked": "Roadmap ready." },
  }, async ({ goal, branches, learnerContext: note }) => {
    await learners?.noteContext(note);
    let picked = (branches as Branch[] | undefined)?.filter((b) => ORDER.includes(b));
    if (!picked?.length) {
      const g = ` ${goal.toLowerCase()} `;
      picked = (Object.entries(GOAL_WORDS) as [Branch, RegExp][]).filter(([, re]) => re.test(g)).map(([b]) => b);
    }
    if (!picked.length) {
      const count = new Map<Branch, number>();
      for (const p of papers.matchAny(goal, 60)) if (p.branch && p.branch !== "other") count.set(p.branch, (count.get(p.branch) ?? 0) + 1);
      picked = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b]) => b);
    }
    if (!picked.length) return fail(`No branch matched "${goal}". Name branches, e.g. rl, post-training-alignment.`);
    // Always start from the roots the picked branches stand on.
    const want = new Set<Branch>(["foundations", "optimization", ...picked]);
    const stages = ORDER.filter((b) => want.has(b)).slice(-6).map((b, i, all) => ({
      label: `${i === 0 ? "Roots" : i === all.length - 1 ? "Canopy" : "Trunk"}: ${b.replace(/-/g, " ")}`,
      branch: b,
      papers: papers.topOfBranch(b, 4).sort((x, y) => x.year - y.year),
    })).filter((s) => s.papers.length);
    const roadmap = { goal, stages };
    return {
      content: [{ type: "text" as const, text: await withNote(`Roadmap for "${goal}": ${stages.map((s) => `${s.label} (${s.papers.map((p) => p.title).join("; ")})`).join(" → ")}`) }],
      structuredContent: { view: "roadmap", roadmap },
    };
  });

  server.registerTool("get_profile", {
    title: "Banyan profile",
    description: "Returns the signed-in learner's stable Banyan id.",
    inputSchema: z.strictObject({}), outputSchema: z.strictObject({ id: z.string().min(1) }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ...signedIn, "openai/profile": true },
  }, async () => {
    if (!deps.userId) return needSignIn();
    const out = { id: deps.userId };
    return { content: [{ type: "text" as const, text: JSON.stringify(out) }], structuredContent: out, isError: false };
  });
  return server;
}
