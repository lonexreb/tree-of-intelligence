import { test, expect } from "@playwright/test";
import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";
import traceSample from "../fixtures/trace_attention.json" with { type: "json" };

for (const width of [360, 900]) {
  test(`trace selection and full paper titles remain usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?fixture=trace");
    const panel = page.frameLocator("iframe");
    const selection = panel.getByRole("region", { name: "Selected paper" });
    const list = panel.getByRole("list", { name: "Papers in this trace" });
    await expect(selection.getByRole("heading")).toHaveText("Attention Is All You Need");
    await expect(list.getByRole("button")).toHaveCount(traceSample.lineage.nodes.length);
    const oldestId = traceSample.lineage.mainLine.at(-1)!;
    const oldest = traceSample.lineage.nodes.find(p => p.id === oldestId)!;
    const row = list.getByRole("button", { name: new RegExp(oldest.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) });
    await row.click();
    await expect(row).toHaveAttribute("aria-pressed", "true");
    await expect(selection.getByRole("heading")).toHaveText(oldest.title);
    await expect(selection.getByRole("link", { name: "Source" })).toHaveAttribute("href", oldest.url);
    // The selection remains pinned at the top while reaching papers near the bottom.
    const selectionBox = await selection.boundingBox();
    const workspaceBox = await panel.getByRole("region", { name: "Research workspace" }).boundingBox();
    expect(selectionBox!.y).toBeGreaterThanOrEqual(workspaceBox!.y);
    expect(selectionBox!.y + selectionBox!.height).toBeLessThanOrEqual(workspaceBox!.y + workspaceBox!.height);
    const frame = page.frames()[1];
    expect(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const bounds = await panel.locator("canvas").evaluate(node => ({
      canvas: node.getBoundingClientRect().width, parent: node.parentElement!.clientWidth,
    }));
    expect(bounds.canvas).toBeLessThanOrEqual(bounds.parent);
    await row.focus();
    await page.keyboard.press("Tab");
    // Every paper remains reachable by keyboard, including non-main references.
    const buttons = list.getByRole("button");
    await buttons.first().focus();
    await page.keyboard.press("Enter");
    await expect(buttons.first()).toHaveAttribute("aria-pressed", "true");
    await expect(selection.getByRole("heading")).toHaveText("Attention Is All You Need");
  });

  test(`canvas labels stay within bounds and selectable for dense roots at ${width}px`, async ({ page }) => {
    const script = buildSync({
      entryPoints: [fileURLToPath(new URL("../src/ascii/BanyanAscii.ts", import.meta.url))],
      bundle: true, format: "iife", globalName: "BanyanUnderTest", write: false,
    }).outputFiles[0].text;
    await page.setViewportSize({ width: width + 40, height: 900 });
    await page.setContent(`<div style="width:${width}px"><canvas style="display:block;max-width:100%"></canvas></div>`);
    await page.addScriptTag({ content: script });
    const result = await page.evaluate(() => {
      const api = (window as any).BanyanUnderTest;
      const canvas = document.querySelector("canvas")!;
      const selected: string[] = [];
      const r = new api.BanyanAscii(canvas, { mode: "fullscreen", onSelect: (n: any) => selected.push(n.id) });
      const seed = { id: "seed", year: 1950, title: "Critique of the Free Volume Theory of the Liquid State" };
      const back = Array.from({ length: 18 }, (_, i) => ({ id: `root-${i}`, year: i < 9 ? 1930 : 1760, title: `Historical mathematical reference ${i} with a deliberately very long title` }));
      const draws: { text: string; x: number; right: number; y: number }[] = [];
      const fill = r.ctx.fillText.bind(r.ctx);
      r.ctx.fillText = (text: string, x: number, y: number) => { draws.push({ text, x, right: x + r.ctx.measureText(text).width, y }); fill(text, x, y); };
      r.showFinal({ seed, back, forward: [], top3: [], stoppedBecause: "year-floor" });
      const hits = r.hits.map((h: any) => ({ id: h.node.id, x: h.x, y: h.y, w: h.w, h: h.h }));
      const labels = draws.filter(d => d.text.startsWith("Historical") || d.text.startsWith("Critique"));
      const last = r.hits.at(-1), box = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new MouseEvent("click", { clientX: box.left + last.x + 2, clientY: box.top + last.y + 2 }));
      const before = canvas.toDataURL();
      r.select(seed.id);
      const changed = before !== canvas.toDataURL();
      r.destroy();
      return { hits, labels, width: r.W, height: r.H, selected, changed };
    });
    expect(result.hits).toHaveLength(19);
    expect(new Set(result.labels.map(l => l.y)).size).toBe(19);
    for (const box of result.hits) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(result.width);
      expect(box.y + box.h).toBeLessThanOrEqual(result.height);
    }
    const ordered = [...result.hits].sort((a, b) => a.y - b.y);
    ordered.slice(1).forEach((box, i) => expect(box.y).toBeGreaterThanOrEqual(ordered[i].y + ordered[i].h));
    for (const label of result.labels) expect(label.right).toBeLessThanOrEqual(result.width);
    expect(result.selected).toEqual(["root-17"]);
    expect(result.changed).toBe(true);
  });
}
