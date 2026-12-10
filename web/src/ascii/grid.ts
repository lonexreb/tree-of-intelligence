export type Cell = { ch: string; color: string; glow: number };

export const BG = "#111214";

/** Fixed char grid on a canvas. set() marks cells dirty; draw() repaints only those. */
export class Grid {
  cols: number;
  rows: number;
  cw: number;
  chh: number;
  font: string;
  cells: Cell[];
  private ctx: CanvasRenderingContext2D;
  private dirty = new Set<number>();

  constructor(canvas: HTMLCanvasElement, cols: number, rows: number, cw = 9, chh = 16) {
    this.cols = cols;
    this.rows = rows;
    this.cw = cw;
    this.chh = chh;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = cols * cw * dpr;
    canvas.height = rows * chh * dpr;
    canvas.style.width = `${cols * cw}px`;
    canvas.style.height = `${rows * chh}px`;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.scale(dpr, dpr);
    // Plex Mono advance is 0.6em, so this font size fills the cell width exactly.
    this.font = `${Math.round(cw / 0.6)}px "IBM Plex Mono", monospace`;
    this.ctx.fillStyle = BG;
    this.ctx.fillRect(0, 0, cols * cw, rows * chh);
    this.cells = Array.from({ length: cols * rows }, () => ({ ch: " ", color: BG, glow: 0 }));
  }

  set(x: number, y: number, ch: string, color: string, glow = 0) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    const c = this.cells[i];
    if (c.ch === ch && c.color === color && c.glow === glow) return;
    // Glow bleeds into neighbours, so repaint them too (draw() paints glowing cells last).
    if (c.glow || glow) {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < this.cols && ny < this.rows) this.dirty.add(ny * this.cols + nx);
        }
    }
    c.ch = ch;
    c.color = color;
    c.glow = glow;
    this.dirty.add(i);
  }

  draw() {
    if (!this.dirty.size) return;
    const { ctx, cw, chh, cells } = this;
    const ids = [...this.dirty].sort((a, b) => cells[a].glow - cells[b].glow);
    this.dirty.clear();
    ctx.font = this.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const i of ids) {
      const x = (i % this.cols) * cw, y = Math.floor(i / this.cols) * chh;
      const c = cells[i];
      ctx.shadowBlur = 0;
      ctx.fillStyle = BG;
      ctx.fillRect(x, y, cw, chh);
      if (c.ch === " ") continue;
      ctx.shadowBlur = c.glow * 10;
      ctx.shadowColor = c.color;
      ctx.fillStyle = c.color;
      ctx.fillText(c.ch, x + cw / 2, y + chh / 2 + 1);
    }
    ctx.shadowBlur = 0;
  }
}
