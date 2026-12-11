import { test, expect } from "@playwright/test";

for (const width of [360, 900]) {
  test(`real Transformer trace displays occurrence evidence and corpus stop at ${width}px`, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/");
    const panel=page.frameLocator("iframe");
    const search=panel.getByRole("textbox",{name:"Search papers"});
    await expect(search).toBeEnabled();
    await search.fill("Attention Is All You Need");
    await panel.getByRole("button",{name:"Search",exact:true}).click();
    const row=panel.locator(".prow").filter({has:panel.getByText("Attention Is All You Need",{exact:true})});
    await row.getByRole("button",{name:"Trace",exact:true}).click();
    const evidence=panel.getByRole("region",{name:"Citation evidence"});
    await expect(evidence).toContainText("22 references matched");
    await expect(evidence.getByRole("listitem")).toHaveCount(3);
    await expect(evidence).toContainText("8 mentions");
    await expect(evidence).toContainText("5 mentions");
    await expect(evidence).toContainText("tied count");
    await expect(evidence.getByRole("link",{name:/Full text/})).toHaveAttribute("href","https://arxiv.org/html/1706.03762v7");
    await expect(panel.locator(".trace-status").first()).toContainText("corpus or identity gap");
    await expect(panel.locator(".trace-status").first()).toContainText("2016");
    await expect(panel.getByRole("list",{name:"Papers in this trace"}).getByRole("button")).toHaveCount(4);
    await evidence.getByRole("button",{name:/Google's Neural Machine Translation System/}).click();
    await expect(evidence).toContainText("19 references matched");
    await expect(evidence).toContainText("up to 12 mentions");
    await expect(evidence.getByRole("listitem")).toHaveCount(0);
    await expect(panel.getByRole("region",{name:"Selected paper"}).getByRole("heading")).toContainText("Google's Neural Machine Translation System");
    expect(await page.frames()[1].evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(panel.getByRole("alert")).toHaveCount(0);
  });
}
