import { test, expect, type Page } from "@playwright/test";

const layouts = ["compact", "studio", "focus"] as const;

async function mockTelemetry(page: Page, calls: string[]) {
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method !== "tools/call") return route.continue();
    calls.push(request.params.name);
    if (request.params.name === "log_interaction") {
      await route.fulfill({ json: { jsonrpc: "2.0", id: request.id,
        result: { content: [], structuredContent: { ok: true } } } });
    } else await route.continue();
  });
}

for (const layout of layouts) {
  for (const width of [360, 1280]) {
    test(`${layout} keeps trace and card controls inside a ${width}px workspace`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      await mockTelemetry(page, []);

      for (const fixture of ["trace", "cards"]) {
        await page.goto(`/?fixture=${fixture}&layout=${layout}`);
        const panel = page.frameLocator("iframe");
        await expect(panel.locator("main.workbench")).toHaveAttribute("data-layout", layout);
        await expect(panel.getByLabel("Workspace layout")).toHaveValue(layout);
        await expect(panel.getByRole("textbox", { name: "Search papers" })).toBeVisible();
        await expect(panel.getByRole("button", { name: "Refresh workspace" })).toBeInViewport();
        await expect(panel.locator(".research-content")).toBeVisible();
        if (fixture === "trace") {
          await expect(panel.getByRole("img", { name: /Lineage of/ })).toBeVisible();
        } else {
          await panel.getByRole("button", { name: "Next card" }).click();
          await expect(panel.getByRole("heading", { name: "A soft lookup", exact: true })).toBeVisible();
        }
        expect(await panel.locator("main.workbench").evaluate(() =>
          document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
      expect(errors).toEqual([]);
    });
  }
}

test("all layouts expose four research destinations and a single global search", async ({ page }) => {
  await page.goto("/");
  const panel = page.frameLocator("iframe");
  await expect(panel.getByRole("status")).toHaveText("Connected");
  for (const layout of layouts) {
    await panel.getByLabel("Workspace layout").selectOption(layout);
    const navigation = panel.getByRole("navigation", { name: "Demo views" });
    await expect(navigation.getByRole("button")).toHaveCount(4);
    for (const name of ["ASCII tree", "Cards", "Roadmap", "Study path"]) {
      await expect(navigation.getByRole("button", { name, exact: true })).toBeVisible();
    }
    await expect(panel.getByRole("button", { name: "Paper browser", exact: true })).toHaveCount(0);
    await expect(panel.getByRole("textbox", { name: "Search papers" })).toHaveCount(1);
  }
  await panel.getByRole("navigation", { name: "Demo views" }).getByRole("button", { name: "Cards", exact: true }).click();
  await expect(panel.getByRole("navigation", { name: "Demo views" }).getByRole("button", { name: "Cards", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("textbox", { name: "Search papers" })).toBeDisabled();
  await expect(panel.getByRole("textbox", { name: "Search papers" })).toHaveAttribute("placeholder", "Sample mode · use live search");
  await panel.getByRole("button", { name: "Use live search", exact: true }).click();
  await expect(panel.getByRole("textbox", { name: "Search papers" })).toBeEnabled();
  await expect(panel.getByRole("textbox", { name: "Search papers" })).toBeFocused();
  await expect(panel.getByRole("heading", { name: "Your workspace starts here", exact: true })).toBeVisible();
});

test("switching workspace layouts preserves the revealed card without reconnecting or calling tools", async ({ page }) => {
  const calls: string[] = [];
  await mockTelemetry(page, calls);
  let connections = 0;
  page.on("request", request => {
    if (request.method() === "POST" && request.url().endsWith("/mcp") && request.postDataJSON()?.method === "initialize") connections++;
  });
  await page.goto("/?fixture=cards&layout=compact");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button", { name: "Card 6", exact: true }).click();
  await panel.getByRole("button", { name: "Show answer", exact: true }).click();
  await expect.poll(() => calls.filter(name => name === "log_interaction").length).toBe(3);
  const answer = await panel.locator(".ans").innerText();
  const before = [...calls];
  const initialConnections = connections;

  for (const layout of ["studio", "focus", "compact"]) {
    await panel.getByLabel("Workspace layout").selectOption(layout);
    await expect(panel.locator("main.workbench")).toHaveAttribute("data-layout", layout);
    await expect(panel.locator(".head")).toContainText("Card 6 of 6");
    await expect(panel.locator(".ans")).toHaveText(answer);
    await expect(panel.getByRole("status")).toHaveText("Connected");
  }
  expect(calls).toEqual(before);
  expect(connections).toBe(initialConnections);
});

test("top search works from a lesson and returning restores its revealed answer", async ({ page }) => {
  const calls: string[] = [];
  const queries: string[] = [];
  await mockTelemetry(page, calls);
  await page.route("**/mcp", async route => {
    const request = route.request().postDataJSON();
    if (request?.method !== "tools/call" || request.params.name !== "search_papers") return route.fallback();
    queries.push(request.params.arguments.query);
    await route.fulfill({ json: { jsonrpc: "2.0", id: request.id, result: { content: [], structuredContent: {
      papers: [{ id: "attention-result", title: "A matching paper", year: 2026, citedBy: 0,
        url: "https://example.com/paper", branch: "attention-transformers", inSnapshot: false }],
    } } } });
  });
  await page.goto("/?fixture=cards");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button", { name: "Card 6", exact: true }).click();
  await panel.getByRole("button", { name: "Show answer", exact: true }).click();
  await expect.poll(() => calls.filter(name => name === "log_interaction").length).toBe(3);
  const answer = await panel.locator(".ans").innerText();
  await panel.getByRole("textbox", { name: "Search papers" }).fill("attention");
  await panel.getByRole("textbox", { name: "Search papers" }).press("Enter");
  await expect(panel.locator(".wb-search-layer .prow")).toContainText("A matching paper");
  expect(queries).toEqual(["attention"]);
  await panel.getByRole("button", { name: "Back to research", exact: true }).click();
  await expect(panel.locator(".wb-search-layer")).not.toBeVisible();
  await expect(panel.getByRole("heading", { name: "Check the scaling idea", exact: true })).toBeVisible();
  await expect(panel.locator(".ans")).toHaveText(answer);
  expect(calls.filter(name => name === "log_interaction")).toHaveLength(3);
});

for (const layout of layouts) {
  test(`${layout} details can close with Escape and restore keyboard focus`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/?fixture=trace&layout=${layout}`);
    const panel = page.frameLocator("iframe");
    const opener = panel.getByRole("button", { name: "Workspace details", exact: true });
    const inspector = panel.locator(".wb-inspector");
    if (await inspector.isVisible()) await panel.getByRole("button", { name: "Close details", exact: true }).click();
    await opener.focus();
    await opener.press("Enter");
    await expect(inspector).toBeVisible();
    const close = panel.getByRole("button", { name: "Close details", exact: true });
    await expect(close).toBeFocused();
    await close.press("Escape");
    await expect(inspector).not.toBeVisible();
    await expect(opener).toBeFocused();
    await opener.press("Enter");
    await close.click();
    await expect(inspector).not.toBeVisible();
    await expect(opener).toBeFocused();
  });
}

test("reduced motion keeps layout changes immediate while preserving the active lesson", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockTelemetry(page, []);
  await page.goto("/?fixture=cards&layout=compact");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button", { name: "Next card" }).click();
  for (const layout of ["studio", "focus", "compact"]) {
    await panel.getByLabel("Workspace layout").selectOption(layout);
    await expect(panel.getByRole("heading", { name: "A soft lookup", exact: true })).toBeVisible();
    const moving = await panel.locator("main.workbench").evaluate(async node => {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return node.getAnimations({ subtree: true }).filter(animation => animation.playState === "running").length;
    });
    expect(moving).toBe(0);
  }
});


for (const layout of layouts) {
  for (const width of [360,1280]) {
    test(`${layout} opens the real Adam reading from global search at ${width}px`,async({page}) => {
      await page.setViewportSize({width,height:900});
      await page.emulateMedia({reducedMotion:"reduce"});
      const calls:string[]=[];
      await mockTelemetry(page,calls);
      await page.goto(`/?layout=${layout}`);
      const panel=page.frameLocator("iframe");
      await expect(panel.getByRole("textbox",{name:"Search papers"})).toBeEnabled();
      await panel.getByRole("textbox",{name:"Search papers"}).fill("Adam: A Method for Stochastic Optimization");
      await panel.getByRole("button",{name:"Search",exact:true}).click();
      const row=panel.locator(".prow").filter({has:panel.getByText("Adam: A Method for Stochastic Optimization",{exact:true})});
      await row.getByRole("button",{name:"Teach me",exact:true}).click();
      await expect(panel.locator(".lesson-reading")).toHaveAttribute("lang","en");
      await expect(panel.getByRole("navigation",{name:"Reading chapters"}).getByRole("button")).toHaveCount(11);
      await expect(panel.locator(".wb-meta")).toContainText("11 reading chapters / English");
      await expect(panel.locator(".wb-search-layer")).toBeHidden();
      await panel.getByRole("button",{name:"2. Two memories",exact:true}).click();
      await expect(panel.getByRole("link",{name:"Gabriel Goh · Why Momentum Really Works",exact:true})).toBeVisible();
      await panel.getByRole("button",{name:"Take one Adam step",exact:true}).click();
      await expect(panel.getByLabel("Current parameter",{exact:true})).toHaveText("1.9000");
      await panel.getByRole("button",{name:"Next card",exact:true}).click();
      await expect(panel.locator(".card-stage").getByRole("heading",{name:"A pointer and a ruler",exact:true})).toBeInViewport();
      const before=calls.length;
      await panel.getByLabel("Workspace layout").selectOption(layout==="compact"?"focus":"compact");
      await expect(panel.locator(".card-stage").getByRole("heading",{name:"A pointer and a ruler",exact:true})).toBeVisible();
      await expect(panel.getByLabel("Current parameter",{exact:true})).toHaveText("1.9000");
      await expect(panel.getByRole("button",{name:"2. Two memories",exact:true})).toHaveAttribute("aria-current","step");
      expect(calls.length).toBe(before);
      expect(await panel.locator("main.workbench").evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight+1)).toBe(true);
      expect(calls.filter(name=>name==="get_micro_lesson")).toHaveLength(1);
      expect(calls).not.toContain("start_lesson_video");
    });
  }
}
