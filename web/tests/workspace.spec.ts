import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
for (const width of [360, 900]) {
  test(`MCP panel connects and refreshes at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:800});
    const errors: string[]=[]; page.on("pageerror",error=>errors.push(error.message));
    await page.goto("/");
    await expect(page.locator("#host-status")).toContainText("MCP connected");
    const panel=page.frameLocator("iframe");
    await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toBeVisible();
    await expect(panel.getByRole("status")).toHaveText("Connected");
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

test("Motion tree draws branches, reveals children in order, and replays", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button", { name: "Tree demo" }).click();
  const root = panel.getByRole("button", { name: "Video World Models" });
  const branches = panel.locator(".motion-demo-branches");
  const children = branches.locator("li > span");
  await expect(branches).toBeHidden();

  const animation = await root.evaluate((button: HTMLButtonElement) => new Promise(resolve => {
    const branchList = document.getElementById(button.getAttribute("aria-controls")!)!;
    const revealed: string[] = [];
    let drewPartialEdge = false;
    const start = performance.now();
    const sample = () => {
      const edge = branchList.querySelector("path");
      const dash = edge ? getComputedStyle(edge).strokeDasharray : "";
      const progress = Number.parseFloat(dash);
      drewPartialEdge ||= progress > 0 && progress < 1;
      const cards = Array.from(branchList.querySelectorAll("li > span"));
      for (const card of cards) {
        const text = card.textContent!;
        if (Number(getComputedStyle(card).opacity) > 0.1 && !revealed.includes(text)) revealed.push(text);
      }
      if (revealed.length === 3 || performance.now() - start > 3000) {
        resolve({ drewPartialEdge, revealed });
      } else {
        requestAnimationFrame(sample);
      }
    };
    button.click();
    requestAnimationFrame(sample);
  }));
  expect(animation).toEqual({
    drewPartialEdge: true,
    revealed: ["Video diffusion", "Autoregressive video", "Interactive simulation"],
  });

  await root.click();
  await expect(branches).toBeHidden();
  await root.click();
  await expect(children.last()).toHaveCSS("opacity", /^0(?:\.00[0-9]+)?$/);
  await expect(children.last()).toHaveCSS("opacity", "1");
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`Motion tree settles after interrupted toggles (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    const panel = page.frameLocator("iframe");
    await panel.getByRole("button", { name: "Tree demo" }).click();
    const root = panel.getByRole("button", { name: "Video World Models" });
    // Interrupt both directions before the normal transition finishes.
    await root.evaluate(async (button: HTMLButtonElement) => {
      for (let i = 0; i < 5; i++) {
        button.click();
        await new Promise(requestAnimationFrame);
      }
    });
    await expect(root).toHaveAttribute("aria-expanded", "true");
    const branches = panel.locator(".motion-demo-branches");
    await expect(branches.locator("li")).toHaveCount(3);
    await expect(branches.locator("li > span").last()).toHaveCSS("opacity", "1");
    await root.focus();
    await root.press("Enter");
    await expect(root).toHaveAttribute("aria-expanded", "false");
    await expect(branches).toBeHidden();
    await root.press("Space");
    await expect(branches.locator("li > span").last()).toHaveCSS("opacity", "1");
    await expect(root).toBeFocused();
    if (reducedMotion === "reduce") {
      // Reduced motion must not leave a delayed child waiting to be drawn.
      expect(await branches.locator("li > span").evaluateAll(nodes =>
        nodes.every(node => getComputedStyle(node).transform === "none" || getComputedStyle(node).transform === "matrix(1, 0, 0, 1, 0, 0)"))).toBe(true);
    }
  });
}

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
