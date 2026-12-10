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
