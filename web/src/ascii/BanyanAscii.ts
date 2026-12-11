// @ts-nocheck
import { animate } from "motion";
// Ported from web/prototype/banyan-ascii.html. ponytail: untyped internals; add strict types when tsc is wired in.
const PAL = {
  bg: "#111214",
  leaf: ["#24502a", "#2f6b34", "#3f8f46", "#5fae5a", "#8ee07f"],
  fruit: "#e0524a",
  wood: ["#7a5f45", "#a3825f", "#c9a57c", "#dcc09a"],
  root: ["#4a3b2c", "#6b5540", "#8a6f53"],
  ground: "#2f5a33",
  trace: "#fff0c2",
  glow: "#ffd27a",
  year: "#e8c27a",
  title: "#e8e6e3",
  dim: "#8d8a85",
  faint: "#55524e",
};
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const seg = (a, b, t) => clamp((t - a) / (b - a), 0, 1);

export class BanyanAscii {
  constructor(canvas, opts = {}) {
    this.c = canvas; this.ctx = canvas.getContext("2d");
    this.opts = { mode: "inline", seed: 7, captions: false, onSelect: null, ...opts };
    this.animation = null; this.model = null; this.progress = 1; this.hits = [];
    this.motionPreference = typeof matchMedia !== "undefined" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    this.reduced = !!this.motionPreference?.matches;
    this._onMotionPreference = (event) => {
      this.reduced = event.matches;
      if (this.reduced && this.model) this.showFinal(this.model);
    };
    this.motionPreference?.addEventListener("change", this._onMotionPreference);
    this._onClick = (e) => this._click(e);
    this._onMove = (e) => { this.c.style.cursor = this._hit(e) ? "pointer" : "default"; };
    canvas.addEventListener("click", this._onClick);
    canvas.addEventListener("mousemove", this._onMove);
    this.resize();
  }
  destroy() {
    this.animation?.stop(); this.animation = null;
    this.motionPreference?.removeEventListener("change", this._onMotionPreference);
    this.c.removeEventListener("click", this._onClick);
    this.c.removeEventListener("mousemove", this._onMove);
  }

  /* ---------- geometry ---------- */
  resize() {
    const inline = this.opts.mode === "inline";
    const W = Math.max(240, this.c.parentElement?.clientWidth || 900);
    // Reserve one readable row per route node, including same-year roots.
    const count = 1 + (this.model?.back.length || 0) + (this.model?.forward.length || 0);
    const H = Math.max(inline ? 480 : Math.min(640, Math.max(420, Math.round(W * 0.5625))), count * 24 + 100);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = W; this.H = H; this.c.width = W * dpr; this.c.height = H * dpr; this.c.style.height = H + "px";
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const compact = inline || W < 600;
    this.cw = compact ? 7.2 : 9.5; this.chh = compact ? 12.5 : 17;
    this.fs = compact ? 11 : 15;
    this.cols = Math.floor(W / this.cw); this.rows = Math.floor(H / this.chh);
    this.ox = (W - this.cols * this.cw) / 2;
    this._build(); this._treeCache = null;
    if (this.model) {
      // Recompute geometry without restarting or completing an in-flight trace.
      this.route = this._route(this.model);
      this._draw(this.progress * this.timeline().final[1]);
    }
  }
  rowOf(year) { // year → grid row; recent years get more height (most papers live there)
    const A = this.anchors;
    for (let i = 0; i < A.length - 1; i++) {
      const [y0, r0] = A[i], [y1, r1] = A[i + 1];
      if (year >= y1 && year <= y0) return lerp(r0, r1, (y0 - year) / (y0 - y1));
    }
    return year > A[0][0] ? A[0][1] : A[A.length - 1][1];
  }
  yearOf(row) {
    const A = this.anchors;
    for (let i = 0; i < A.length - 1; i++) {
      const [y0, r0] = A[i], [y1, r1] = A[i + 1];
      if (row >= r0 && row <= r1) return lerp(y0, y1, (row - r0) / (r1 - r0));
    }
    return row < A[0][1] ? A[0][0] : A[A.length - 1][0];
  }
  trunkX(row) { const t = (row - this.BEAM) / (this.GROUND - this.BEAM); return this.cx - 2 + Math.sin(t * 2.4) * 2.2 - (1 - t) * 1.5; }
  rootX(row) { const t = (row - this.GROUND) / (this.BOTTOM - this.GROUND); return this.trunkX(this.GROUND) - t * this.cols * 0.035 - Math.sin(t * 5) * 0.8; }

  /* ---------- procedural banyan (deterministic from seed) ---------- */
  _build() {
    const R = rng(this.opts.seed), C = this.cols, N = this.rows;
    this.TOP = this.opts.mode === "inline" ? 5 : 4; this.GROUND = Math.round(N * 0.58); this.BOTTOM = N - 2;
    this.BEAM = this.GROUND - Math.round((this.GROUND - this.TOP) * 0.30);
    this.cx = Math.round(C * 0.5);
    const G = this.GROUND, B = this.BEAM, T = this.TOP, BOT = this.BOTTOM;
    this.anchors = [[2026, T], [2017, T + (B - T) * 0.42], [2000, B + 0.5], [1940, G],
                    [1900, G + (BOT - G) * 0.30], [1850, G + (BOT - G) * 0.55], [1800, G + (BOT - G) * 0.80], [1760, BOT]];
    const cells = this.cells = new Array(C * N).fill(null);
    const put = (x, y, ch, color, a = 1, kind = "leaf") => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= C || y >= N) return;
      cells[y * C + x] = { ch, color, a, kind, birth: 0 };
    };
    const hwBase = C * 0.40, hwTop = C * 0.13;
    // canopy foliage
    for (let y = T; y < B; y++) {
      const t = (y - T) / (B - T), hw = lerp(hwTop, hwBase, Math.pow(t, 0.7));
      for (let x = Math.floor(this.cx - hw - 2); x <= this.cx + hw + 2; x++) {
        const edge = Math.abs(x - this.cx) / hw;
        if (edge > 1 + (R() - 0.5) * 0.12) continue;
        if (R() > 0.97 - t * 0.06) continue;
        const r = R();
        if (r < 0.035) { put(x, y, "o", PAL.fruit, 0.95, "fruit"); continue; }
        const ch = r < 0.35 ? "*" : r < 0.55 ? "+" : r < 0.7 ? "o" : r < 0.82 ? "." : r < 0.92 ? ":" : "@";
        const lvl = clamp(Math.round(1.6 + (1 - edge) * 1.4 + (R() - 0.3) * 1.6), 1, 4);
        put(x, y, ch, PAL.leaf[lvl], 0.85 + R() * 0.15, "leaf");
      }
    }
    // branches inside the canopy
    for (let k = 0; k < 7; k++) {
      const ang = lerp(-1.25, 1.25, k / 6) + (R() - 0.5) * 0.2;
      let x = this.cx + (R() - 0.5) * 3, y = B - 1;
      const len = (B - T) * (0.6 + R() * 0.4);
      for (let i = 0; i < len * 1.6; i++) {
        x += Math.sin(ang) * 1.3; y -= Math.cos(ang) * 0.75;
        if (y < T + 1) break;
        put(x, y, Math.abs(Math.sin(ang)) < 0.3 ? "|" : ang < 0 ? "\\" : "/", PAL.wood[1], 0.85, "wood");
      }
    }
    // beam (the long horizontal limb)
    for (let x = this.cx - hwBase * 0.96; x <= this.cx + hwBase * 0.96; x++) {
      put(x, B, R() < 0.85 ? "@" : "=", PAL.wood[3], 1, "wood");
      put(x, B + 1, R() < 0.7 ? "@" : "#", PAL.wood[2], 0.9, "wood");
      if (R() < 0.6) put(x, B + 2, R() < 0.5 ? "/" : "\\", PAL.wood[0], 0.55, "wood");
    }
    // aerial-root pillars + thin drops (what makes it a banyan)
    const pillars = [-0.9, -0.7, -0.48, -0.28, 0.26, 0.46, 0.68, 0.9].map((f) => this.cx + f * hwBase);
    for (const px of pillars) for (let y = B + 2; y < G; y++) { put(px, y, "@", PAL.wood[2], 0.9, "wood"); put(px + 1, y, R() < 0.7 ? "@" : "|", PAL.wood[1], 0.8, "wood"); }
    for (let x = this.cx - hwBase; x <= this.cx + hwBase; x++) {
      if (R() < 0.55) { const len = 2 + R() * (G - B - 2); for (let y = B + 3; y < B + 3 + len; y++) if (!cells[Math.round(y) * C + Math.round(x)]) put(x, y, R() < 0.6 ? ":" : "|", PAL.wood[1], 0.38, "drop"); }
    }
    // trunk
    for (let y = B; y <= G; y++) {
      const t = (y - B) / (G - B), w = 4.5 + Math.pow(t, 2.5) * 6 + Math.pow(1 - t, 3) * 3, x0 = this.trunkX(y);
      for (let dx = -w; dx <= w; dx++) {
        if (Math.abs(Math.sin((dx + y * 0.35) * 1.3)) < 0.12 && Math.abs(dx) < w - 1.5) continue; // braid gaps
        const ch = dx <= -w + 0.5 ? "/" : dx >= w - 0.5 ? "\\" : R() < 0.85 ? "@" : "#";
        put(x0 + dx, y, ch, PAL.wood[2 + (R() < 0.3 ? 1 : 0)], 0.95, "wood");
      }
    }
    // ground line
    for (let x = 0; x < C; x++) put(x, G, R() < 0.5 ? "_" : R() < 0.5 ? "-" : "=", PAL.ground, 0.55, "ground");
    // roots: main root (the trace follows it) + random-walk roots
    for (let y = G + 1; y <= BOT; y++) { const x = this.rootX(y); put(x, y, "@", PAL.root[2], 0.9, "root"); put(x + 1, y, "|", PAL.root[1], 0.6, "root"); }
    const walk = (x, y, dir, life, th0) => { let th = th0;
      while (life-- > 0 && y < BOT) {
        y += 1; x += dir + (R() - 0.5) * 0.6;
        const ch = dir < -0.25 ? "/" : dir > 0.25 ? "\\" : "|";
        const depth = (y - G) / (BOT - G);
        for (let k = 0; k < th; k++) put(x + k * Math.sign(dir || 1), y, k === 0 ? ch : "@", PAL.root[Math.max(0, 2 - Math.floor(depth * 3))], 0.85 - depth * 0.4, "root");
        if (depth > 0.35) th = Math.max(1, th - (R() < 0.15 ? 1 : 0));
        if (R() < 0.08) put(x + 2 * Math.sign(dir || 1), y, "=", PAL.root[0], 0.45, "root");
        if (R() < 0.06 && life > 4) walk(x, y, dir + (R() - 0.5) * 1.4, Math.floor(life * 0.6), 1);
      }
    };
    for (let k = 0; k < 13; k++) { const dir = lerp(-2.6, 2.6, k / 12) + (R() - 0.5) * 0.4; walk(this.trunkX(G) + dir * 2.5, G, dir, (BOT - G) * (0.55 + R() * 0.45), 3); }
    // birth time = the cell's year, so the tree grows from the roots up (1760 → 2026)
    for (let y = 0; y < N; y++) for (let x = 0; x < C; x++) {
      const c = cells[y * C + x]; if (!c) continue;
      c.birth = clamp((this.yearOf(y) - 1760) / (2026 - 1760), 0, 1) * 0.92 + R() * 0.08;
    }
  }

  /* ---------- trace path from the model ---------- */
  _route(model) {
    const seedRow = this.rowOf(model.seed.year), seedX = this.cx + this.cols * 0.07;
    const fwdSlope = 1.9;
    const gx = (row) => {
      if (row >= this.GROUND) return this.rootX(row);
      if (row >= this.BEAM) return this.trunkX(row);
      if (row >= seedRow) return lerp(this.trunkX(this.BEAM), seedX, (this.BEAM - row) / Math.max(1, this.BEAM - seedRow));
      return seedX + (seedRow - row) * fwdSlope;
    };
    const nodeAt = (n) => ({ ...n, row: this.rowOf(n.year), x: gx(this.rowOf(n.year)) });
    const seed = nodeAt(model.seed);
    const back = model.back.map(nodeAt), fwd = model.forward.map(nodeAt);
    const path = (r0, r1) => { // cells from row r0 to r1 (either direction), gap-free
      const out = [], step = r1 > r0 ? 1 : -1; let px = gx(r0);
      for (let r = Math.round(r0); step > 0 ? r <= Math.round(r1) : r >= Math.round(r1); r += step) {
        const x = gx(r), dx = x - px;
        const n = Math.max(1, Math.ceil(Math.abs(dx)));
        for (let i = 1; i <= n; i++) {
          const xi = px + (dx * i) / n;
          out.push({ x: Math.round(xi), y: r, ch: Math.abs(dx) < 0.5 ? (r % 2 ? "@" : "#") : (dx * step > 0 ? (step > 0 ? "\\" : "/") : (step > 0 ? "/" : "\\")) });
        }
        px = x;
      }
      return out;
    };
    const oldest = back.length ? back[back.length - 1] : seed, newest = fwd.length ? fwd[fwd.length - 1] : seed;
    return { seed, back, fwd, backPath: path(seed.row, oldest.row), fwdPath: path(seed.row, newest.row), oldest, newest };
  }

  /* ---------- timeline ---------- */
  timeline() {
    const inline = this.opts.mode === "inline";
    const k = inline ? 0.62 : 1; // the inline widget runs faster than the 30 s promo
    const T = { grow: [0, 3.2], type: [3.4, 5.0], found: [5.0, 5.6], top3: [5.6, 7.4], back: [7.6, 13.5], fwd: [13.8, 16.6], final: [16.8, 17.6] };
    if (!this.model?.forward?.length) { T.fwd = [T.back[1], T.back[1]]; T.final = [T.back[1] + 0.2, T.back[1] + 1.0]; }
    for (const key in T) T[key] = T[key].map((v) => v * k);
    return T;
  }

  play(model) {
    this.animation?.stop(); this.animation = null;
    this.model = model; this.selectedId = model.seed.id; this.progress = 0; this.resize();
    if (this.reduced) return this.showFinal(model);
    this.progress = 0;
    this._draw(0);
    // Motion owns the finite frame loop; the renderer retains its staged easing.
    this.animation = animate(0, 1, {
      duration: this.timeline().final[1], ease: "linear",
      onUpdate: (progress) => {
        this.progress = progress;
        this._draw(progress * this.timeline().final[1]);
      },
      onComplete: () => { this.animation = null; this.progress = 1; },
    });
  }
  showFinal(model) {
    this.animation?.stop(); this.animation = null;
    this.model = model; this.selectedId = model.seed.id; this.progress = 1; this.resize();
    this._draw(this.timeline().final[1]);
  }

  select(id) {
    // An explicit selection should be visible immediately, even before the
    // animated trace has reached this historical node.
    this.animation?.stop(); this.animation = null; this.progress = 1;
    this.selectedId = id;
    if (this.model) this._draw(this.progress * this.timeline().final[1]);
  }
  _fit(text, width) {
    if (this.ctx.measureText(text).width <= width) return text;
    let end = text.length;
    while (end > 0 && this.ctx.measureText(text.slice(0, end) + "…").width > width) end--;
    return end ? text.slice(0, end) + "…" : "";
  }

  /* ---------- drawing ---------- */
  _draw(t) {
    const ctx = this.ctx, TL = this.timeline(), R = this.route, m = this.model;
    const cw = this.cw, chh = this.chh, ox = this.ox, C = this.cols, N = this.rows;
    const X = (x) => ox + x * cw, Y = (y) => (y + 0.8) * chh;
    ctx.fillStyle = PAL.bg; ctx.fillRect(0, 0, this.W, this.H);
    ctx.textBaseline = "alphabetic";
    const grow = ease(seg(TL.grow[0], TL.grow[1], t));
    const tracing = t >= TL.back[0];
    const dim = tracing ? lerp(1, 0.38, ease(seg(TL.back[0], TL.back[0] + 0.6, t))) : 1;

    // tree (cached bitmap with glow once fully grown; per-cell while growing)
    if (grow >= 1) {
      if (!this._treeCache || this._treeCache.key !== this.W + "x" + this.H + this.opts.mode) this._treeCache = this._renderTree(X, Y);
      ctx.globalAlpha = dim; ctx.drawImage(this._treeCache.cv, 0, 0, this.W, this.H); ctx.globalAlpha = 1;
    } else {
    ctx.font = `600 ${this.fs}px ${MONO}`;
    for (let y = 0; y < N; y++) for (let x = 0; x < C; x++) {
      const c = this.cells[y * C + x]; if (!c) continue;
      const a = clamp((grow - c.birth) / 0.06, 0, 1) * c.a * (c.kind === "fruit" ? Math.max(dim, 0.6) : dim);
      if (a <= 0.01) continue;
      ctx.globalAlpha = a; ctx.fillStyle = c.color; ctx.fillText(c.ch, X(x), Y(y));
    }
    }
    ctx.globalAlpha = 1;

    // header: year counter (top-left) + wordmark (top-right)
    const backP = ease(seg(TL.back[0], TL.back[1], t)), fwdP = ease(seg(TL.fwd[0], TL.fwd[1], t));
    let headRow = null;
    if (t >= TL.fwd[0]) headRow = lerp(R.seed.row, R.newest.row, fwdP);
    else if (tracing) headRow = lerp(R.seed.row, R.oldest.row, backP);
    let counter;
    if (t >= TL.final[0]) counter = `${R.oldest.year} – ${R.newest.year}`;
    else if (headRow !== null) counter = String(Math.round(clamp(this.yearOf(headRow), R.oldest.year, R.newest.year)));
    else counter = String(Math.round(lerp(R.oldest.year, R.newest.year, grow)));
    ctx.font = `${this.fs + 5}px ${SERIF}`; ctx.fillStyle = PAL.dim; ctx.textAlign = "left";
    ctx.fillText(counter, 14, this.fs + 12);
    ctx.textAlign = "right"; ctx.font = `${this.fs + 3}px ${SERIF}`; ctx.fillText("Banyan Tree", this.W - 14, this.fs + 12);
    ctx.textAlign = "left";

    // search box (types the user's query)
    if (t >= TL.type[0] && t < TL.back[0]) {
      const q = m.query || m.seed.title, n = Math.round(q.length * seg(TL.type[0], TL.type[1] - 0.2, t));
      const caret = (Math.floor(t * 2.5) % 2 === 0) ? "_" : " ";
      const bw = Math.min(this.W * 0.42, 380), bx = this.W / 2 - bw / 2, by = 8;
      ctx.globalAlpha = ease(seg(TL.type[0], TL.type[0] + 0.3, t)) * (1 - seg(TL.back[0] - 0.4, TL.back[0], t));
      ctx.strokeStyle = PAL.year; ctx.setLineDash([3, 3]); ctx.strokeRect(bx, by, bw, this.fs + 12); ctx.setLineDash([]);
      ctx.fillStyle = "#16181b"; ctx.fillRect(bx + 1, by + 1, bw - 2, this.fs + 10);
      ctx.font = `${this.fs}px ${MONO}`; ctx.fillStyle = PAL.title; ctx.fillText(this._fit("> " + q.slice(0, n) + (n < q.length ? caret : ""), bw - 16), bx + 8, by + this.fs + 3);
      if (t >= TL.found[0]) {
        ctx.fillStyle = PAL.year; ctx.globalAlpha *= ease(seg(TL.found[0], TL.found[1], t));
        ctx.fillText(`found · ${m.seed.year} · ${m.seed.meta || ""}`.replace(/ · $/, ""), bx + 8, by + this.fs * 2 + 14);
      }
      ctx.globalAlpha = 1;
    }

    // seed glow before the trace starts
    if (t >= TL.found[0]) {
      const pulse = t < TL.back[0] ? 0.6 + 0.4 * Math.sin(t * 6) : 1;
      this._halo(X(R.seed.x), Y(R.seed.row) - chh * 0.3, 10 + 6 * pulse, 0.55 * pulse);
    }

    // top-3 references box
    if (t >= TL.top3[0] && t < TL.back[0] + 0.6 && m.top3?.length) {
      const a = ease(seg(TL.top3[0], TL.top3[0] + 0.3, t)) * (1 - seg(TL.back[0], TL.back[0] + 0.6, t));
      const bw = Math.min(cw * 46, this.W - 20), bx = Math.max(10, Math.min(X(R.seed.x) + cw * 4, this.W - bw - 10)), lh = this.fs + 5;
      const by = Math.min(Y(R.seed.row) + chh * 1.2, this.H - lh * (m.top3.length + 2) - 10);
      ctx.globalAlpha = a; ctx.fillStyle = "rgba(17,18,20,0.92)"; ctx.fillRect(bx, by, bw, lh * (m.top3.length + 2));
      ctx.strokeStyle = PAL.faint; ctx.setLineDash([2, 3]); ctx.strokeRect(bx, by, bw, lh * (m.top3.length + 2)); ctx.setLineDash([]);
      ctx.font = `${this.fs - 1}px ${MONO}`; ctx.fillStyle = PAL.title; ctx.fillText(this._fit(m.rankingBasis === "in-paper-occurrences" ? "TOP 3 · mentions within this paper" : "TOP 3 · total citations across papers", bw - 16), bx + 8, by + lh);
      const maxW = Math.max(...m.top3.map((r) => r.weight));
      m.top3.forEach((r, i) => {
        const fill = ease(seg(TL.top3[0] + 0.3 + i * 0.2, TL.top3[0] + 1.1 + i * 0.2, t));
        const bars = "#".repeat(Math.max(1, Math.round((r.weight / (maxW || 1)) * 5 * fill)));
        ctx.fillStyle = PAL.year; ctx.fillText(String(r.year), bx + 8, by + lh * (i + 2.2));
        ctx.fillStyle = PAL.title; ctx.fillText(this._fit(r.title, bw - cw * 13 - 16), bx + 8 + cw * 6, by + lh * (i + 2.2));
        ctx.fillStyle = PAL.glow; ctx.fillText(bars, bx + bw - cw * 6, by + lh * (i + 2.2));
      });
      ctx.globalAlpha = 1;
    }

    // left year axis (during and after the trace)
    if (tracing) {
      const a = ease(seg(TL.back[0], TL.back[0] + 0.6, t));
      ctx.globalAlpha = a * 0.7; ctx.font = `${this.fs - 3}px ${MONO}`; ctx.fillStyle = PAL.faint;
      ctx.fillRect(40, Y(this.TOP) - chh, 1, Y(this.BOTTOM) - Y(this.TOP) + chh);
      for (const yr of [2026, 2017, 2000, 1980, 1960, 1940, 1900, 1850, 1800, 1760]) {
        if (yr < R.oldest.year - 5) continue;
        ctx.fillText(String(yr), 12, Y(this.rowOf(yr)) - chh * 0.3);
      }
      if (headRow !== null && t < TL.final[0]) {
        ctx.globalAlpha = 1; ctx.fillStyle = PAL.year; ctx.font = `${this.fs - 1}px ${MONO}`;
        ctx.fillText("> " + counter, 4, Y(headRow) - chh * 0.3);
        ctx.globalAlpha = 0.25; ctx.setLineDash([2, 4]); ctx.strokeStyle = PAL.year;
        ctx.beginPath(); ctx.moveTo(44, Y(headRow) - chh * 0.55); ctx.lineTo(X(this.route.seed.x), Y(headRow) - chh * 0.55); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }

    // lit trace cells + moving head
    const drawPath = (cells, p) => {
      const progress = cells.length * p, n = Math.floor(progress), fraction = progress - n;
      ctx.font = `bold ${this.fs}px ${MONO}`; ctx.shadowColor = PAL.glow; ctx.shadowBlur = 8; ctx.fillStyle = PAL.trace;
      for (let i = 0; i < n; i++) { const c = cells[i]; ctx.fillText(c.ch, X(c.x), Y(c.y)); ctx.fillText(c.ch, X(c.x + 1), Y(c.y)); }
      // Fade the next character and interpolate the leading glow between grid cells.
      // This preserves the ASCII route while avoiding a whole-cell jump each frame.
      if (n < cells.length) {
        const next = cells[n];
        ctx.globalAlpha = fraction;
        ctx.fillText(next.ch, X(next.x), Y(next.y)); ctx.fillText(next.ch, X(next.x + 1), Y(next.y));
        ctx.globalAlpha = 1;
      }
      ctx.shadowBlur = 0;
      if (!cells.length || n >= cells.length) return null;
      const previous = cells[Math.max(0, n - 1)], next = cells[n];
      return { x: lerp(previous.x, next.x, fraction), y: lerp(previous.y, next.y, fraction) };
    };
    let head = null;
    if (tracing) head = drawPath(R.backPath, backP) || head;
    if (t >= TL.fwd[0]) head = drawPath(R.fwdPath, fwdP) || head;
    if (head && t < TL.final[0]) this._halo(X(head.x + 0.5), Y(head.y) - chh * 0.3, 16, 0.9);

    // Persistent titles with bounded, non-overlapping label/hit rectangles.
    this.hits = [];
    const all = [R.seed, ...R.back, ...R.fwd].sort((a, b) => a.row - b.row);
    const gap = 24, labelY = new Map();
    let last = 40;
    for (const n of all) { last = Math.max(last + gap, Y(n.row) - chh * 0.15); labelY.set(n.id, last); }
    last = this.H - 36;
    for (const n of [...all].reverse()) { last = Math.min(last, labelY.get(n.id)); labelY.set(n.id, last); last -= gap; }
    const label = (n) => {
      const ly = labelY.get(n.id), lx = Math.max(52, Math.min(X(n.x) + cw * 4, this.W * 0.46));
      ctx.font = `${this.fs - 1}px ${MONO}`;
      const selected = this.selectedId === n.id;
      ctx.fillStyle = selected ? "#39301e" : "rgba(17,18,20,0.88)";
      ctx.fillRect(lx - 5, ly - this.fs - 4, this.W - lx - 5, 22);
      if (selected) { ctx.strokeStyle = PAL.year; ctx.strokeRect(lx - 5, ly - this.fs - 4, this.W - lx - 5, 22); }
      ctx.strokeStyle = selected ? PAL.year : PAL.faint;
      ctx.beginPath(); ctx.moveTo(X(n.x), Y(n.row) - chh * 0.3); ctx.lineTo(lx - 7, ly - 4); ctx.stroke();
      ctx.fillStyle = PAL.year; ctx.fillText(String(n.year), lx, ly);
      let w = ctx.measureText(String(n.year)).width;
      const L = m.levels, lv = L?.byId?.[n.id];
      const meter = lv !== undefined ? "█".repeat(lv) + "░".repeat(5 - lv) + (L.due?.includes(n.id) ? " ⟳" : "") : "";
      const meterW = meter ? ctx.measureText(meter).width + cw : 0;
      const title = this._fit(n.title, this.W - lx - w - cw * 1.5 - meterW - 12);
      ctx.fillStyle = PAL.title; ctx.fillText(title, lx + w + cw * 1.5, ly);
      w += cw * 1.5 + ctx.measureText(title).width;
      if (meter) {
        const mx = lx + w + cw, done = lv >= (L.target ?? 4);
        if (L.focus === n.id) this._halo(mx + cw * 2.5, ly - chh * 0.3, 14, 0.6);
        ctx.fillStyle = done ? PAL.leaf[4] : PAL.glow;
        ctx.fillText(meter, mx, ly);
      }
      this.hits.push({ node: n, x: lx - 5, y: ly - this.fs - 4, w: this.W - lx - 5, h: 22 });
    };
    if (t >= TL.found[0]) label(R.seed);
    if (tracing) for (const n of R.back) {
      const reach = (n.row - R.seed.row) / Math.max(1, R.oldest.row - R.seed.row);
      if (backP >= reach - 0.001) label(n);
    }
    if (t >= TL.fwd[0]) for (const n of R.fwd) {
      const reach = (R.seed.row - n.row) / Math.max(1, R.seed.row - R.newest.row);
      if (fwdP >= reach - 0.001) label(n);
    }

    if (t >= TL.final[0] && m.stoppedBecause === "no-references") {
      ctx.globalAlpha = 0.7; ctx.font = `${this.fs - 2}px ${MONO}`; ctx.fillStyle = PAL.dim;
      ctx.fillText(this._fit("Available reference data ends here", this.W - 28), 14, this.H - 8);
      ctx.globalAlpha = 1;
    }

    // optional promo captions (off inside ChatGPT)
    if (this.opts.captions) {
      const caps = [[TL.type[0], TL.top3[0], "Search any paper."], [TL.top3[0], TL.back[0], "It finds the 3 papers it builds on, weighted by citations."],
                    [TL.back[0], TL.fwd[0], "Then theirs, and theirs, down to the roots."], [TL.fwd[0], TL.final[0], "And forward, to today."],
                    [TL.final[0], 1e9, `Every idea, traced from ${R.oldest.year} to today.`]];
      const cap = caps.find(([a, b]) => t >= a && t < b);
      if (cap) { ctx.globalAlpha = ease(seg(cap[0], cap[0] + 0.4, t)); ctx.font = `${this.fs + 6}px ${SERIF}`; ctx.fillStyle = PAL.title; ctx.fillText(cap[2], 16, this.H - 16); ctx.globalAlpha = 1; }
    }
  }
  _renderTree(X, Y) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), cv = document.createElement("canvas");
    cv.width = this.W * dpr; cv.height = this.H * dpr; const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = `600 ${this.fs}px ${MONO}`; g.textBaseline = "alphabetic";
    for (let pass = 0; pass < 2; pass++) for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const c = this.cells[y * this.cols + x]; if (!c) continue;
      const bright = c.kind === "fruit" || c.color === PAL.leaf[4] || c.color === PAL.leaf[3] || c.color === PAL.wood[3];
      if (pass === 0 && !bright) continue;
      g.shadowColor = pass === 0 ? c.color : "transparent"; g.shadowBlur = pass === 0 ? 6 : 0;
      g.globalAlpha = c.a * (pass === 0 ? 0.5 : 1); g.fillStyle = c.color; g.fillText(c.ch, X(x), Y(y));
    }
    return { cv, key: this.W + "x" + this.H + this.opts.mode };
  }
  _halo(x, y, r, a) {
    const g = this.ctx.createRadialGradient(x, y, 0, x, y, r * 2);
    g.addColorStop(0, `rgba(255,240,194,${a})`); g.addColorStop(0.4, `rgba(255,210,122,${a * 0.5})`); g.addColorStop(1, "rgba(255,210,122,0)");
    this.ctx.fillStyle = g; this.ctx.beginPath(); this.ctx.arc(x, y, r * 2, 0, Math.PI * 2); this.ctx.fill();
  }
  _hit(e) {
    const b = this.c.getBoundingClientRect(), x = (e.clientX - b.left) * this.W / b.width, y = (e.clientY - b.top) * this.H / b.height;
    return this.hits.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
  }
  _click(e) { const h = this._hit(e); if (h) { this.select(h.node.id); this.opts.onSelect?.(h.node); } }
}

/* ---------- adapter: shared/types.ts Lineage → renderer model ---------- */
export function toTraceModel(lineage, query, levels) {
  const byId = new Map(lineage.nodes.map((p) => [p.id, p]));
  const pick = (p) => ({ id: p.id, year: p.year, title: p.title, paper: p });
  const seed = byId.get(lineage.seed);
  const back = lineage.mainLine.slice(1).map((id) => pick(byId.get(id)));
  const top3 = lineage.edges.filter((e) => e.from === lineage.seed).sort((a, b) => b.weight - a.weight).slice(0, 3)
    .map((e) => ({ ...pick(byId.get(e.to)), weight: e.weight }));
  const forward = (lineage.forward || []).map(pick).sort((a, b) => a.year - b.year);
  return { query: query || seed.title, seed: { ...pick(seed), meta: seed.arxivId ? `arXiv ${seed.arxivId}` : "" }, back, forward, top3, stoppedBecause: lineage.stoppedBecause, rankingBasis: lineage.rankingBasis, levels };
}
