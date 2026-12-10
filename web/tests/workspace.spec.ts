import { test, expect } from "@playwright/test";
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
