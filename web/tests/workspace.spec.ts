import { test, expect, type FrameLocator, type Route } from "@playwright/test";
import traceSample from "../fixtures/trace_attention.json" with { type: "json" };
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
for (const width of [360, 900]) {
  test(`MCP panel connects and refreshes at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:800});
    const errors: string[]=[]; page.on("pageerror",error=>errors.push(error.message));
    await page.goto("/");
    await expect(page.locator("#host-status")).toContainText("MCP connected");
    const panel=page.frameLocator("iframe");
    await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toBeVisible();
    await expect(panel.getByRole("status")).toHaveText("Connected");
    await expect(panel.getByRole("button", { name: "Tree demo", exact: true })).toHaveCount(0);
    await expect(panel.locator(".motion-demo")).toHaveCount(0);
    await panel.getByRole("button",{name:"Refresh workspace"}).click();
    await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
    await expect(panel.getByRole("alert")).toHaveCount(0);
    const frame=page.frames()[1];
    expect(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    if(width===900) await page.screenshot({path:"test-results/empty-mcp-panel.png"});
  });
}
test("failed refresh is recoverable and keeps content",async({page})=>{
  await page.goto("/");const panel=page.frameLocator("iframe");
  await expect(panel.getByRole("status")).toHaveText("Connected");
  await page.route("**/mcp",route=>route.fulfill({status:503,body:"Unavailable"}));
  await panel.getByRole("button",{name:"Refresh workspace"}).click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toBeVisible();
  await page.unroute("**/mcp");
  await panel.getByRole("button",{name:"Refresh workspace"}).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

for (const fixture of ["trace", "cards", "roadmap", "path", "tree"]) {
  test(`main's ${fixture} view renders through the MCP host bridge`, async ({page}) => {
    const errors: string[]=[]; page.on("pageerror",error=>errors.push(error.message));
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto(`/?fixture=${fixture}`);
    await expect(page.locator("#host-status")).toContainText(`Sample fixture: ${fixture}`);
    const panel=page.frameLocator("iframe");
    await expect(panel.locator(".research-content")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Tree demo", exact: true })).toHaveCount(0);
    await expect(panel.locator(".motion-demo")).toHaveCount(0);
    await expect(panel.getByRole("alert")).toHaveCount(0);
    if(fixture==="trace") await expect(panel.getByRole("img",{name:/Lineage of/})).toBeVisible();
    if(fixture==="cards") {
      await expect(panel.getByRole("button",{name:"Next card"})).toBeEnabled();
      await panel.getByRole("button",{name:"Next card"}).click();
      await expect(panel.getByRole("button",{name:"Previous card"})).toBeEnabled();
    }
    if(fixture==="tree") await expect(panel.getByRole("textbox",{name:"Search papers"})).toBeVisible();
    expect(errors).toEqual([]);
  });
}
test("ASCII trace animation runs without replacing the teammate renderer", async ({page}) => {
  const errors: string[]=[];page.on("pageerror",error=>errors.push(error.message));
  await page.setViewportSize({width:1200,height:900});
  await page.goto("/?fixture=trace");
  const canvas=page.frameLocator("iframe").locator("canvas");
  await expect(canvas).toBeVisible();
  const before=await canvas.evaluate((node:HTMLCanvasElement)=>node.toDataURL());
  await expect.poll(()=>canvas.evaluate((node:HTMLCanvasElement)=>node.toDataURL())).not.toBe(before);
  await page.screenshot({path:"test-results/merged-ascii-preview.png"});
  expect(errors).toEqual([]);
});

test("rapid card navigation resets answers without animation-triggered tool calls", async ({ page }) => {
  const events: string[] = [];
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method === "tools/call" && request.params.name === "log_interaction") {
      events.push(request.params.arguments.event);
      await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: { content: [], structuredContent: { ok: true } } } });
    } else await route.continue();
  });
  await page.goto("/?fixture=cards");
  const panel = page.frameLocator("iframe");
  await expect(panel.getByRole("heading", { name: "Why drop recurrence?" })).toBeVisible();
  await panel.getByRole("button", { name: "Card 6", exact: true }).click();
  await panel.getByRole("button", { name: "Show answer", exact: true }).click();
  await expect(panel.locator(".ans")).toBeVisible();
  // Jump while the previous card is still exiting; navigation controls remain live.
  await panel.getByRole("button", { name: "Card 3", exact: true }).click({ force: true });
  await panel.getByRole("button", { name: "Card 6", exact: true }).click({ force: true });
  await expect(panel.getByRole("heading", { name: "Check the scaling idea" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Show answer", exact: true })).toBeVisible();
  await expect(panel.locator(".card")).toHaveCount(1);
  await expect(panel.locator(".ans")).toHaveCount(0);
  await expect.poll(() => events.filter(event => event === "card_open").length).toBe(4);
  expect(events.filter(event => event === "reveal_early")).toHaveLength(1);
  // The same selected dot must not mount or log the card again.
  await panel.getByRole("button", { name: "Card 6", exact: true }).click();
  await panel.getByRole("button", { name: "Show answer", exact: true }).click();
  await expect.poll(() => events.filter(event => event === "reveal_early").length).toBe(2);
  expect(events.filter(event => event === "card_open")).toHaveLength(4);
});

test("long lesson content and revealed answers remain reachable at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method === "tools/call" && request.params.name === "open_research_panel") {
      await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: {
        content: [{ type: "text", text: "Long lesson test fixture" }],
        structuredContent: { view: "cards", lesson: {
          paper: { id: "long-test", title: "Long lesson", year: 2026, citedBy: 0, url: "https://example.com/paper", branch: "attention-transformers", inSnapshot: false },
          cards: [{ kind: "check", title: "Long content check", body: "A readable explanation that should wrap and remain scrollable. ".repeat(40),
            math: "Attention(Q,K,V) = softmax(QK / sqrt(d_k)) V ".repeat(8),
            question: { n: 1, ask: "Can you reach the answer below?", answer: "Yes. The final answer is fully readable.", type: "conceptual" } }],
          model: "sample", cached: true,
        } },
      } } });
    } else if (request?.method === "tools/call" && request.params.name === "log_interaction") {
      await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: { content: [], structuredContent: { ok: true } } } });
    } else await route.continue();
  });
  await page.goto("/");
  const panel = page.frameLocator("iframe");
  await expect(panel.getByRole("heading", { name: "Long content check" })).toBeVisible();
  const reveal = panel.getByRole("button", { name: "Show answer", exact: true });
  await reveal.scrollIntoViewIfNeeded();
  await expect(reveal).toBeInViewport();
  await reveal.click();
  const answer = panel.locator(".ans");
  await answer.scrollIntoViewIfNeeded();
  await expect(answer).toBeInViewport({ ratio: 1 });
  await expect(answer).toHaveText("Yes. The final answer is fully readable.");
  const frame = page.frames()[1];
  expect(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await answer.evaluate(node => {
    const card = node.closest(".card")!.getBoundingClientRect();
    return node.getBoundingClientRect().bottom <= card.bottom;
  })).toBe(true);
});

test("refreshing the same lesson keeps the selected card and revealed answer", async ({ page }) => {
  const cards = JSON.parse(readFileSync(new URL("../fixtures/cards_attention.json", import.meta.url), "utf8"));
  const events: string[] = [];
  let refreshed = 0;
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method === "tools/call" && request.params.name === "get_workspace") {
      refreshed++;
      await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: {
        content: [], structuredContent: cards,
      } } });
    } else if (request?.method === "tools/call" && request.params.name === "log_interaction") {
      events.push(request.params.arguments.event);
      await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: { content: [], structuredContent: { ok: true } } } });
    } else await route.continue();
  });
  await page.goto("/?fixture=cards");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button", { name: "Card 6", exact: true }).click();
  await panel.getByRole("button", { name: "Show answer", exact: true }).click();
  await expect(panel.locator(".ans")).toBeVisible();
  await expect.poll(() => events.filter(event => event === "card_open").length).toBe(2);
  await panel.getByRole("button", { name: "Refresh workspace" }).click();
  await expect.poll(() => refreshed).toBe(1);
  await expect(panel.getByRole("button", { name: "Refresh workspace" })).toBeEnabled();
  await expect(panel.locator(".head")).toContainText("Card 6 of 6");
  await expect(panel.getByRole("heading", { name: "Check the scaling idea" })).toBeVisible();
  await expect(panel.locator(".ans")).toHaveText(cards.lesson.cards[5].question.answer);
  await expect(panel.getByRole("button", { name: "Show answer", exact: true })).toHaveCount(0);
  expect(events.filter(event => event === "card_open")).toHaveLength(2);
  expect(events.filter(event => event === "reveal_early")).toHaveLength(1);
});

test("path refresh fills the changed meter, reorders due items, and clears its highlight", async ({ page }) => {
  const updated = JSON.parse(readFileSync(new URL("../fixtures/path_skillmap.json", import.meta.url), "utf8"));
  const changed = updated.path.items.find((item: { paper: { id: string } }) => item.paper.id === "gae");
  changed.level = 4;
  changed.status = "done";
  delete updated.path.items.find((item: { paper: { id: string } }) => item.paper.id === "pg").due;
  updated.path.items.find((item: { paper: { id: string } }) => item.paper.id === "s").due = "2000-01-01T00:00:00Z";
  updated.path.overall = 0.75;
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method === "tools/call" && request.params.name === "get_workspace") {
      await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: {
        content: [], structuredContent: updated,
      } } });
    } else await route.continue();
  });
  await page.goto("/?fixture=path");
  const panel = page.frameLocator("iframe");
  const rows = panel.locator(".row");
  const meter = rows.filter({ hasText: "Generalized Advantage" });
  await expect(meter).toContainText("[░░░░░░░░░░]");
  await panel.getByRole("button", { name: "Refresh workspace" }).click();
  await expect(rows).toHaveText([
    /Attention Is All You Need.*due/,
    /Policy Gradient Methods/,
    /Trust Region Policy/,
    /Proximal Policy/,
    /Generalized Advantage/,
    /Training LMs to Follow/,
  ]);
  await expect(meter).toContainText("[████████░░]");
  await expect(meter).toContainText("4/5");
  await expect(panel.locator(".grid > pre").first()).toContainText("75%");
  await expect(meter).toHaveCSS("box-shadow", "none");
  // Layout motion must also settle at the new order, not just update DOM ordering.
  await expect.poll(async () => rows.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top)
    .every((top, i, positions) => i === 0 || top > positions[i - 1]))).toBe(true);
});


const searchPaper = (id: string, title: string) => ({
  id, title, year: 2026, citedBy: 0, url: `https://example.com/${id}`,
  branch: "attention-transformers", inSnapshot: false,
});

test("paper search keeps newer results when an older response arrives last", async ({ page }) => {
  let releaseOlder!: () => void;
  const olderReleased = new Promise<void>(resolve => { releaseOlder = resolve; });
  let finishOlder!: () => void;
  const olderFinished = new Promise<void>(resolve => { finishOlder = resolve; });
  const queries: string[] = [];
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method !== "tools/call" || request.params.name !== "search_papers") return route.continue();
    const query = request.params.arguments.query;
    queries.push(query);
    if (query === "older") await olderReleased;
    await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: {
      content: [], structuredContent: { papers: [searchPaper(query, `${query} result`)] },
    } } });
    if (query === "older") finishOlder();
  });
  await page.goto("/?fixture=tree");
  const panel = page.frameLocator("iframe");
  const input = panel.getByRole("textbox", { name: "Search papers" });
  const submit = panel.getByRole("button", { name: "Search", exact: true });
  await input.fill("older");
  await submit.click();
  await expect.poll(() => queries).toEqual(["older"]);
  await expect(panel.locator('[aria-busy="true"]')).toBeVisible();
  await input.fill("newer");
  await expect(submit).toBeEnabled();
  await input.press("Enter");
  await expect(panel.locator(".prow")).toHaveText(/newer result/);
  await expect(panel.locator('[aria-busy="true"]')).toHaveCount(0);
  releaseOlder();
  await olderFinished;
  // Let the fulfilled transport message and React update pass through the iframe.
  await panel.locator(".grid").evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(panel.locator(".prow")).toHaveCount(1);
  await expect(panel.locator(".prow")).toHaveText(/newer result/);
  expect(queries).toEqual(["older", "newer"]);
});

test("replaced paper rows stop accepting input while they animate out", async ({ page }) => {
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method !== "tools/call" || request.params.name !== "search_papers") return route.continue();
    const query = request.params.arguments.query;
    await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: {
      content: [], structuredContent: { papers: [searchPaper(query, `${query} result`)] },
    } } });
  });
  await page.goto("/?fixture=tree");
  const panel = page.frameLocator("iframe");
  const input = panel.getByRole("textbox", { name: "Search papers" });
  await input.fill("Old");
  await panel.getByRole("button", { name: "Search", exact: true }).click();
  await expect(panel.locator(".prow")).toContainText("Old result");
  const exitState = panel.locator(".grid").evaluate(node => new Promise(resolve => {
    const observer = new MutationObserver(() => {
      const rows = [...node.querySelectorAll(".prow")];
      if (!rows.some(row => row.textContent?.includes("New result"))) return;
      const old = rows.filter(row => row.textContent?.includes("Old result"));
      observer.disconnect();
      resolve({ retainedForExit: old.length === 1,
        inputDisabled: old.every(row => [...row.querySelectorAll("button")].every(button => !!button.closest("[inert]"))) });
    });
    observer.observe(node, { childList: true, subtree: true, attributes: true });
  }));
  await input.fill("New");
  await panel.getByRole("button", { name: "Search", exact: true }).click();
  expect(await exitState).toEqual({ retainedForExit: true, inputDisabled: true });
  await expect(panel.locator(".prow")).toHaveCount(1);
  await expect(panel.locator(".prow")).toContainText("New result");
  await expect(panel.getByRole("button", { name: "Trace", exact: true })).toHaveCount(1);
});

test("reduced-motion paper results appear together without movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method !== "tools/call" || request.params.name !== "search_papers") return route.continue();
    await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: {
      content: [], structuredContent: { papers: [1, 2, 3, 4].map(i => searchPaper(`result-${i}`, `Result ${i}`)) },
    } } });
  });
  await page.goto("/?fixture=tree");
  const panel = page.frameLocator("iframe");
  const appearance = panel.locator(".grid").evaluate(node => new Promise(resolve => {
    const observer = new MutationObserver(() => {
      const rows = [...node.querySelectorAll(".prow")];
      if (rows.length !== 4) return;
      observer.disconnect();
      // Two paint ticks permit zero-duration Motion updates, but no stagger wait.
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(rows.map(row => {
        const style = getComputedStyle(row.parentElement!);
        return { opacity: style.opacity, transform: style.transform };
      }))));
    });
    observer.observe(node, { childList: true, subtree: true });
  }));
  await panel.getByRole("textbox", { name: "Search papers" }).fill("attention");
  await panel.getByRole("button", { name: "Search", exact: true }).click();
  const styles = await appearance as { opacity: string; transform: string }[];
  expect(styles).toHaveLength(4);
  for (const style of styles) {
    expect(style.opacity).toBe("1");
    expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(style.transform);
  }
});


test("Canvas trace preserves progress on resize and settles when reduced motion is enabled", async ({ page }) => {
  const fixture = JSON.parse(readFileSync(new URL("../fixtures/trace_attention.json", import.meta.url), "utf8"));
  const renderer = buildSync({
    entryPoints: [fileURLToPath(new URL("../src/ascii/BanyanAscii.ts", import.meta.url))],
    bundle: true, format: "iife", globalName: "BanyanUnderTest", write: false,
  }).outputFiles[0].text;
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setContent('<div id="stage" style="width:900px"><canvas></canvas></div>');
  await page.addScriptTag({ content: renderer });
  await page.evaluate(fixture => {
    const api = (window as any).BanyanUnderTest;
    const renderer = new api.BanyanAscii(document.querySelector("canvas"), { mode: "inline", seed: 7 });
    const frames: number[] = [];
    const draw = renderer._draw.bind(renderer);
    renderer._draw = (time: number) => { frames.push(time); draw(time); };
    const model = api.toTraceModel(fixture.lineage, "Attention Is All You Need", fixture.levels);
    (window as any).traceLifecycle = { renderer, frames, model };
    renderer.play(model);
  }, fixture);
  await expect.poll(() => page.evaluate(() => (window as any).traceLifecycle.frames.at(-1))).toBeGreaterThan(0);
  const resized = await page.evaluate(() => {
    const { renderer, frames } = (window as any).traceLifecycle;
    const before = frames.at(-1);
    document.getElementById("stage")!.style.width = "700px";
    renderer.resize();
    return { before, after: frames.at(-1), final: renderer.timeline().final[1], width: renderer.W };
  });
  expect(resized.after).toBe(resized.before);
  expect(resized.after).toBeLessThan(resized.final);
  expect(resized.width).toBe(700);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => page.evaluate(() => {
    const { renderer, frames } = (window as any).traceLifecycle;
    return frames.at(-1) === renderer.timeline().final[1];
  })).toBe(true);
  const settled = await page.evaluate(async () => {
    const { renderer, frames } = (window as any).traceLifecycle;
    const count = frames.length;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    renderer.destroy();
    return frames.length === count;
  });
  expect(settled).toBe(true);
});

const demoCases = [
  {view:"trace",button:"ASCII tree"},
  {view:"cards",button:"Cards"},
  {view:"roadmap",button:"Roadmap"},
  {view:"path",button:"Study path"},
  {view:"tree",button:"Paper browser"},
] as const;
type DemoView = typeof demoCases[number]["view"];

async function expectDemoView(panel: FrameLocator, view: DemoView) {
  await expect(panel.getByText("Demo · sample data, not live research", {exact:true})).toBeVisible();
  await expect(panel.locator(".research-content")).toBeVisible();
  if (view === "trace") await expect(panel.getByRole("img",{name:/Lineage of/})).toBeVisible();
  if (view === "cards") await expect(panel.locator(".card")).toBeVisible();
  if (view === "roadmap") await expect(panel.getByText("Goal: post-training RL",{exact:true})).toBeVisible();
  if (view === "path") await expect(panel.locator("pre").filter({hasText:"Path: post-training RL"})).toBeVisible();
  if (view === "tree") await expect(panel.getByRole("textbox",{name:"Search papers"})).toBeVisible();
}

for (const {view,button} of demoCases) {
  test(`the real MCP tool opens and refreshes the ${view} demo`, async ({page}) => {
    const calls: unknown[] = [];
    const errors: string[] = [];
    page.on("pageerror",error => errors.push(error.message));
    page.on("request", request => {
      if (!request.url().endsWith("/mcp") || request.method() !== "POST") return;
      const message = request.postDataJSON();
      if (message?.method === "tools/call" && message.params?.name === "open_demo_view") calls.push(message.params.arguments);
    });
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/");
    await expect(page.locator("#host-status")).toContainText("MCP connected");
    await expect(page.locator("#host-status")).not.toContainText("Sample fixture");
    const panel = page.frameLocator("iframe");
    await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toBeVisible();

    await panel.getByRole("navigation",{name:"Demo views"}).getByRole("button",{name:button,exact:true}).click();
    await expectDemoView(panel,view);
    expect(calls).toEqual([{view}]);
    if (view === "cards") {
      await panel.getByRole("button",{name:"Next card"}).click();
      await expect(panel.getByRole("heading",{name:"A soft lookup",exact:true})).toBeVisible();
      await expect(panel.getByRole("button",{name:"Previous card"})).toBeEnabled();
    }

    await panel.getByRole("button",{name:"Refresh workspace"}).click();
    await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
    await expectDemoView(panel,view);
    expect(calls).toEqual([{view},{view}]);
    await expect(panel.getByRole("alert")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("a failed demo switch retains the active view and can be retried", async ({page}) => {
  await page.goto("/");
  const panel = page.frameLocator("iframe");
  const views = panel.getByRole("navigation",{name:"Demo views"});
  await views.getByRole("button",{name:"Cards",exact:true}).click();
  await expectDemoView(panel,"cards");

  await page.route("**/mcp",route=>route.fulfill({status:503,body:"Unavailable"}));
  await views.getByRole("button",{name:"Roadmap",exact:true}).click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expectDemoView(panel,"cards");

  await page.unroute("**/mcp");
  await views.getByRole("button",{name:"Roadmap",exact:true}).click();
  await expectDemoView(panel,"roadmap");
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

test("failed demo refresh retains the selected view and recovers", async ({page}) => {
  await page.goto("/");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("navigation",{name:"Demo views"}).getByRole("button",{name:"Cards",exact:true}).click();
  await expectDemoView(panel,"cards");

  await page.route("**/mcp",route=>route.fulfill({status:503,body:"Unavailable"}));
  await panel.getByRole("button",{name:"Refresh workspace"}).click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expectDemoView(panel,"cards");

  await page.unroute("**/mcp");
  await panel.getByRole("button",{name:"Refresh workspace"}).click();
  await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expectDemoView(panel,"cards");
});

test("demo backend controls are disabled while card navigation and reveal remain usable", async ({page}) => {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on("pageerror",error => errors.push(error.message));
  await page.goto("/");
  const panel = page.frameLocator("iframe");
  await expect(panel.getByRole("status")).toHaveText("Connected");
  page.on("request", request => {
    if (!request.url().endsWith("/mcp") || request.method() !== "POST") return;
    const message = request.postDataJSON();
    if (message?.method === "tools/call") calls.push(message.params.name);
  });
  const views = panel.getByRole("navigation",{name:"Demo views"});
  await views.getByRole("button",{name:"Cards",exact:true}).click();
  await expectDemoView(panel,"cards");
  await expect(panel.getByRole("button",{name:"Save to path",exact:true})).toHaveCount(0);
  await expect(panel.getByRole("button",{name:"Next card"})).toBeEnabled();
  await panel.getByRole("button",{name:"Next card"}).click();
  await expect(panel.getByRole("heading",{name:"A soft lookup",exact:true})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Previous card"})).toBeEnabled();
  await panel.getByRole("button",{name:"Card 3",exact:true}).click();
  await panel.getByRole("button",{name:"In plain English",exact:true}).click();
  await expect(panel.locator(".card .plain")).toHaveText("Look up which words match, then blend what they say.");
  await panel.getByRole("button",{name:"Card 4",exact:true}).click();
  const diagram = panel.locator(".card .diagram");
  const firstStep = await diagram.innerText();
  await panel.getByRole("button",{name:"Next step",exact:true}).click();
  await expect(diagram).not.toHaveText(firstStep);
  await panel.getByRole("button",{name:"Card 6",exact:true}).click();
  await expect(panel.getByRole("button",{name:"Save to path",exact:true})).toBeDisabled();
  await expect(panel.getByRole("button",{name:"Show answer",exact:true})).toBeEnabled();
  await panel.getByRole("button",{name:"Show answer",exact:true}).click();
  await expect(panel.locator(".card .ans")).toHaveText("No. Dividing every score by the same positive number keeps their order; it only softens the softmax.");
  await expect(panel.getByRole("button",{name:"Saved",exact:true})).toHaveCount(0);

  await views.getByRole("button",{name:"Roadmap",exact:true}).click();
  await expectDemoView(panel,"roadmap");
  for (const action of ["Trace","Teach me"]) {
    const controls = panel.getByRole("button",{name:action,exact:true});
    expect(await controls.count()).toBeGreaterThan(0);
    for (const control of await controls.all()) await expect(control).toBeDisabled();
  }
  await views.getByRole("button",{name:"Study path",exact:true}).click();
  await expectDemoView(panel,"path");
  const pathRows = panel.locator(".research-content button.row");
  expect(await pathRows.count()).toBeGreaterThan(0);
  for (const row of await pathRows.all()) await expect(row).toBeDisabled();
  // The local test host has no ui/message capability; capable hosts expose this disabled.
  const quiz = panel.getByRole("button",{name:"Quiz me",exact:true});
  if (await quiz.count()) await expect(quiz).toBeDisabled();
  await views.getByRole("button",{name:"Paper browser",exact:true}).click();
  await expectDemoView(panel,"tree");
  await expect(panel.getByRole("textbox",{name:"Search papers"})).toBeDisabled();
  await expect(panel.getByRole("button",{name:"Search",exact:true})).toBeDisabled();
  expect(calls).toEqual(Array(4).fill("open_demo_view"));
  expect(errors).toEqual([]);
});

for (const scenario of [
  {action:"refresh",outcome:"success"},
  {action:"switch",outcome:"success"},
  {action:"refresh",outcome:"tool-error"},
  {action:"switch",outcome:"transport-error"},
] as const) {
  test(`a newer host result survives an older ${scenario.action} ${scenario.outcome}`, async ({page}) => {
    const errors: string[] = [];
    page.on("pageerror",error => errors.push(error.message));
    await page.goto("/");
    const panel = page.frameLocator("iframe");
    const views = panel.getByRole("navigation",{name:"Demo views"});
    await views.getByRole("button",{name:"Cards",exact:true}).click();
    await expectDemoView(panel,"cards");

    // Hold only the next real MCP call; the simulated host result remains independent.
    let capture: (route: Route) => void = () => {};
    const pending = new Promise<Route>(resolve => { capture = resolve; });
    let waiting = true;
    await page.route("**/mcp", route => {
      const request = route.request();
      const message = request.method() === "POST" ? request.postDataJSON() : undefined;
      if (waiting && message?.method === "tools/call" && message.params?.name === "open_demo_view") {
        waiting = false;
        capture(route);
      } else return route.continue();
    });
    if (scenario.action === "refresh") await panel.getByRole("button",{name:"Refresh workspace"}).click();
    else await views.getByRole("button",{name:"Roadmap",exact:true}).click();
    const older = await pending;
    const response = scenario.outcome === "success" ? await older.fetch() : undefined;

    // This is the standard notification emitted when a conversational tool opens a new view.
    await page.locator("iframe").evaluate((node: HTMLIFrameElement) => {
      node.contentWindow!.postMessage({jsonrpc:"2.0",method:"ui/notifications/tool-result",params:{
        content:[{type:"text",text:"Demo · sample data, not live research"}],
        structuredContent:{view:"tree",demo:{source:"bundled-fixture",label:"Demo · sample data, not live research"}},
      }},"*");
    });
    await expectDemoView(panel,"tree");

    if (response) await older.fulfill({response});
    else if (scenario.outcome === "tool-error") await older.fulfill({
      contentType:"application/json",json:{jsonrpc:"2.0",id:older.request().postDataJSON().id,
        result:{isError:true,content:[{type:"text",text:"Older request failed"}]}},
    });
    else await older.fulfill({status:503,body:"Unavailable"});

    await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
    await expectDemoView(panel,"tree");
    await expect(panel.getByRole("alert")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("card telemetry does not cancel a pending live workspace refresh", async ({page}) => {
  let telemetry = 0;
  let capture: (route: Route) => void = () => {};
  const pending = new Promise<Route>(resolve => { capture = resolve; });
  await page.route("**/mcp", route => {
    const request = route.request();
    const message = request.method() === "POST" ? request.postDataJSON() : undefined;
    if (message?.method === "tools/call" && message.params?.name === "log_interaction") {
      telemetry += 1;
      // Exercise a successful data-only result without storing learner signals.
      return route.fulfill({json:{jsonrpc:"2.0",id:message.id,
        result:{content:[{type:"text",text:"ok"}],structuredContent:{ok:true}}}});
    }
    if (message?.method === "tools/call" && message.params?.name === "get_workspace") capture(route);
    else return route.continue();
  });
  await page.goto("/?fixture=cards");
  const panel = page.frameLocator("iframe");
  await expect(panel.getByRole("status")).toHaveText("Connected");
  await expect.poll(() => telemetry).toBe(1);

  await panel.getByRole("button",{name:"Refresh workspace"}).click();
  const refresh = await pending;
  const response = await refresh.fetch();
  await panel.getByRole("button",{name:"Next card"}).click();
  await expect(panel.getByRole("heading",{name:"A soft lookup",exact:true})).toBeVisible();
  await expect.poll(() => telemetry).toBe(2);

  await refresh.fulfill({response});
  await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

for (const order of ["older-first","newer-first"] as const) {
  test(`the newer local render wins when responses arrive ${order}`, async ({page}) => {
    let captureRefresh: (route: Route) => void = () => {};
    let captureTrace: (route: Route) => void = () => {};
    const pendingRefresh = new Promise<Route>(resolve => { captureRefresh = resolve; });
    const pendingTrace = new Promise<Route>(resolve => { captureTrace = resolve; });
    await page.route("**/mcp", route => {
      const request = route.request();
      const message = request.method() === "POST" ? request.postDataJSON() : undefined;
      if (message?.method === "tools/call" && message.params?.name === "get_workspace") captureRefresh(route);
      else if (message?.method === "tools/call" && message.params?.name === "trace_lineage") captureTrace(route);
      else return route.continue();
    });
    await page.goto("/?fixture=roadmap");
    const panel = page.frameLocator("iframe");
    await expect(panel.getByRole("status")).toHaveText("Connected");
    await panel.getByRole("button",{name:"Refresh workspace"}).click();
    const refresh = await pendingRefresh;
    const response = await refresh.fetch();
    await panel.getByRole("button",{name:"Trace",exact:true}).first().click();
    const trace = await pendingTrace;
    const finishTrace = () => trace.fulfill({json:{jsonrpc:"2.0",id:trace.request().postDataJSON().id,
      result:{content:[{type:"text",text:"Test lineage fixture"}],structuredContent:traceSample}}});

    if (order === "older-first") {
      await refresh.fulfill({response});
      await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toBeVisible();
      await finishTrace();
    } else {
      await finishTrace();
      await expect(panel.getByRole("img",{name:/Lineage of/})).toBeVisible();
      await refresh.fulfill({response});
    }
    await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
    await expect(panel.getByRole("img",{name:/Lineage of/})).toBeVisible();
    await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toHaveCount(0);
    await expect(panel.getByRole("alert")).toHaveCount(0);
  });
}

test("Teach me uses the host tutor, falls back to a brief, and stays disabled for demos", async ({ page }) => {
  const fixture = JSON.parse(readFileSync(new URL("../fixtures/roadmap_rl.json", import.meta.url), "utf8"));
  const paper = fixture.roadmap.stages.at(-1).papers[0];
  const harness = buildSync({
    stdin: {
      contents: `import { createRoot } from "react-dom/client";
        import { MotionConfig } from "motion/react";
        import { RoadmapView, setSendMessage } from "./src/views";
        const root = createRoot(document.getElementById("root"));
        const calls = [], messages = [];
        const render = (demo, hostMessages) => {
          setSendMessage(hostMessages ? async text => { messages.push(text); } : null);
          root.render(<MotionConfig reducedMotion="always"><RoadmapView
            roadmap={${JSON.stringify(fixture.roadmap)}} demo={demo}
            call={async (name, args) => { calls.push({ name, args }); return {}; }}
          /></MotionConfig>);
        };
        window.lessonActions = { calls, messages, render };
        render(false, true);`,
      loader: "tsx", resolveDir: fileURLToPath(new URL("../", import.meta.url)),
    },
    bundle: true, format: "iife", jsx: "automatic", write: false,
  }).outputFiles[0].text;
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({ content: harness });
  const teach = page.getByRole("button", { name: "Teach me", exact: true }).first();
  await teach.click();
  await expect.poll(() => page.evaluate(() => (window as any).lessonActions.messages)).toEqual([
    `Teach me "${paper.title}" (${paper.id}) with Banyan cards.`,
  ]);
  expect(await page.evaluate(() => (window as any).lessonActions.calls)).toEqual([]);

  await page.evaluate(() => (window as any).lessonActions.render(false, false));
  await teach.click();
  await expect.poll(() => page.evaluate(() => (window as any).lessonActions.calls)).toEqual([
    { name: "get_micro_lesson", args: { paperId: paper.id } },
  ]);

  await page.evaluate(() => (window as any).lessonActions.render(true, true));
  await expect(teach).toBeDisabled();
  expect(await page.evaluate(() => (window as any).lessonActions.messages.length)).toBe(1);
  expect(await page.evaluate(() => (window as any).lessonActions.calls.length)).toBe(1);
});
