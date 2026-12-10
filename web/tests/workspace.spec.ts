import { test, expect, type FrameLocator, type Route } from "@playwright/test";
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
      await expect(panel.getByRole("heading",{name:"Soft lookup",exact:true})).toBeVisible();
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
  await expect(panel.getByRole("button",{name:"Save to path",exact:true})).toBeDisabled();
  await expect(panel.getByRole("button",{name:"Next card"})).toBeEnabled();
  await panel.getByRole("button",{name:"Next card"}).click();
  await expect(panel.getByRole("heading",{name:"Soft lookup",exact:true})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Previous card"})).toBeEnabled();
  await panel.getByRole("button",{name:"Card 5",exact:true}).click();
  await expect(panel.getByRole("button",{name:"Answer",exact:true})).toBeEnabled();
  await panel.getByRole("button",{name:"Answer",exact:true}).click();
  await expect(panel.getByText("They vanish: softmax saturates, so scaling keeps logits in a trainable range.",{exact:true})).toBeVisible();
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
