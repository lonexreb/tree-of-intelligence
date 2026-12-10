export type Kind = "leaf" | "wood" | "aerial" | "root" | "ground";
export type TreeCell = { ch: string; kind: Kind; color: string };
export type Pt = { x: number; y: number };

export type Banyan = {
  cols: number;
  rows: number;
  canopyTop: number;
  trunkTop: number;
  groundRow: number;
  cells: (TreeCell | null)[];
  /** One limb per branch, left to right. tip = endpoint, path = wood cells it covers. */
  limbs: { tip: Pt; path: Pt[] }[];
  /** Mirrored roots below ground, same order as limbs. */
  roots: { tip: Pt; path: Pt[] }[];
};

const C = {
  leafLo: "#2E7D32", leafHi: "#66BB6A",
  woodDark: "#6D4C41", wood: "#8D6E63", woodLight: "#A1887F",
  ground: "#4E443C",
};

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerpColor(a: string, b: string, t: number) {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  t = Math.max(0, Math.min(1, t));
  return "#" + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, "0")).join("");
}

const bezier = (a: Pt, c: Pt, b: Pt, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  });

/** Deterministic procedural banyan: wide canopy with aerial roots, braided trunk, compressed mirrored roots. */
export function growBanyan(seed: number, cols: number, rows: number, limbCount = 7): Banyan {
  const r = rng(seed);
  const cells: (TreeCell | null)[] = new Array(cols * rows).fill(null);
  const canopyTop = 1;
  const trunkTop = Math.round(rows * 0.42);
  const groundRow = Math.round(rows * 0.72);
  const cx = Math.floor(cols / 2);
  const isWood = (c: TreeCell | null) => !!c && (c.kind === "wood" || c.kind === "root" || c.kind === "aerial");

  const put = (x: number, y: number, ch: string, kind: Kind, color: string) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return;
    const i = y * cols + x;
    if (kind !== "leaf" && isWood(cells[i]) && cells[i]!.ch !== ch) ch = "#"; // crossings braid
    cells[i] = { ch, kind, color };
  };

  // Rasterise a float polyline; each cell's char follows the local slope.
  const stroke = (pts: Pt[], kind: Kind, color: string): Pt[] => {
    const cs: Pt[] = [];
    for (const p of pts) {
      const c = { x: Math.round(p.x), y: Math.round(p.y) };
      const last = cs[cs.length - 1];
      if (!last || last.x !== c.x || last.y !== c.y) cs.push(c);
    }
    cs.forEach((c, i) => {
      const a = cs[Math.max(0, i - 2)], b = cs[Math.min(cs.length - 1, i + 2)];
      const dx = b.x - a.x, dy = b.y - a.y;
      const s = dx === 0 ? Infinity : Math.abs(dy / dx);
      const ch = s > 2.5 ? "|" : s < 0.35 ? "_" : Math.sign(dx) === -Math.sign(dy) ? "/" : "\\";
      put(c.x, c.y, ch, kind, color);
    });
    return cs;
  };

  // Limbs: fan from trunk top; outer limbs run lower and flatter (banyan spread).
  const limbCurves: Pt[][] = [];
  for (let i = 0; i < limbCount; i++) {
    const t = limbCount === 1 ? 0.5 : i / (limbCount - 1);
    const edge = Math.abs(t - 0.5) * 2;
    const s = { x: cx + (t - 0.5) * 4, y: trunkTop };
    const e = {
      x: cols * (0.06 + 0.88 * t) + (r() - 0.5) * 3,
      y: canopyTop + 2 + edge * (trunkTop - canopyTop - 5) + r() * 2,
    };
    const c = { x: s.x + (e.x - s.x) * 0.3, y: Math.min(s.y, e.y) - 1 - (1 - edge) * 2 };
    limbCurves.push(bezier(s, c, e, 80));
  }

  // Foliage: elliptical blobs at limb tips and mid-limbs, plus a few crown fillers.
  const blobs: { x: number; y: number; rx: number; ry: number }[] = [];
  const rx0 = cols / (limbCount * 1.5);
  for (const curve of limbCurves) {
    const tip = curve[curve.length - 1], mid = curve[curve.length >> 1];
    blobs.push({ x: tip.x, y: tip.y - 1, rx: rx0 * (0.9 + r() * 0.4), ry: 3 + r() * 1.5 });
    blobs.push({ x: mid.x, y: mid.y - 1.5, rx: rx0 * 0.8, ry: 2.5 + r() });
  }

  for (let y = canopyTop; y <= trunkTop + 1; y++)
    for (let x = 0; x < cols; x++) {
      let d = 0;
      for (const b of blobs) d = Math.max(d, 1 - ((x - b.x) / b.rx) ** 2 - ((y - b.y) / b.ry) ** 2);
      d += (r() - 0.5) * 0.3;
      if (d < 0.2) continue;
      put(x, y, d > 0.6 ? "*" : d > 0.35 ? "+" : ".", "leaf", lerpColor(C.leafLo, C.leafHi, d));
    }

  // Braided trunk: four strands weaving around the centre, flared at base and crown.
  for (let k = 0; k < 4; k++) {
    const pts: Pt[] = [];
    for (let y = groundRow - 1; y >= trunkTop; y--) {
      const up = groundRow - 1 - y;
      const w = 3.5 + 4 * Math.max(0, 1 - up / 3) + 2 * Math.max(0, 1 - (y - trunkTop) / 3);
      pts.push({ x: cx + w * Math.sin(k * 1.6 + up * 0.45), y });
    }
    stroke(pts, "wood", k % 2 ? C.wood : C.woodLight);
  }
  for (let y = trunkTop; y < groundRow; y++) {
    const row = cells.slice(y * cols, (y + 1) * cols);
    const l = row.findIndex(isWood), rr = cols - 1 - [...row].reverse().findIndex(isWood);
    for (let x = l + 1; x < rr; x++) if (!isWood(cells[y * cols + x])) put(x, y, "|", "wood", C.woodDark);
  }

  const limbs = limbCurves.map((curve) => {
    const path = stroke(curve, "wood", C.wood);
    const tip = path[path.length - 1];
    for (const dir of [-1, 1]) // twigs
      stroke(bezier(tip, { x: tip.x + dir * 2, y: tip.y - 1 }, { x: tip.x + dir * (2 + r() * 2), y: tip.y - 2 }, 10), "wood", C.woodLight);
    return { tip, path };
  });

  // Aerial roots: drop from the canopy underside; some reach the ground as prop roots.
  const aerialCount = Math.floor(cols / 7);
  for (let i = 0; i < aerialCount; i++) {
    const x = Math.round(cols * (0.08 + 0.84 * r()));
    if (Math.abs(x - cx) < 6) continue;
    let y0 = -1;
    for (let y = canopyTop; y <= trunkTop + 1; y++) if (cells[y * cols + x]?.kind === "leaf") y0 = y;
    if (y0 < 0) continue;
    const prop = r() < 0.45;
    const y1 = prop ? groundRow - 1 : Math.min(groundRow - 2, y0 + 2 + Math.floor(r() * (groundRow - y0) * 0.5));
    for (let y = y0 + 1; y <= y1; y++) put(x, y, y === y1 && !prop ? "." : "|", "aerial", prop ? C.wood : C.woodLight);
  }

  for (let x = 0; x < cols; x++) put(x, groundRow, "_", "ground", C.ground);

  // Roots: the limbs mirrored below ground, compressed vertically and slightly inward.
  const rootRows = rows - groundRow - 1;
  const scale = (rootRows - 1) / (trunkTop - canopyTop);
  const roots = rootRows < 1 ? [] : limbCurves.map((curve) => {
    const path = stroke(curve.map((p) => ({ x: cx + (p.x - cx) * 0.6, y: groundRow + 1 + (trunkTop - p.y) * scale })), "root", C.woodDark);
    return { tip: path[path.length - 1], path };
  });

  return { cols, rows, canopyTop, trunkTop, groundRow, cells, limbs, roots };
}

export const toText = (t: Banyan) =>
  Array.from({ length: t.rows }, (_, y) => t.cells.slice(y * t.cols, (y + 1) * t.cols).map((c) => c?.ch ?? " ").join("")).join("\n");
