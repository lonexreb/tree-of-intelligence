import { test, expect } from "@playwright/test";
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
