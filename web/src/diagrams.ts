// Bruno card diagrams as monospace text (plugin/skills/bruno-micro-lesson/SKILL.md "Diagrams").
// `steps` is revealed line by line by the cards view; everything else is drawn at once.
import type { Diagram } from "../../shared/types";

const SPARK = "▁▂▃▄▅▆▇█";
const pad = (s: string, n: number) => s.length >= n ? s.slice(0, n) : s + " ".repeat(n - s.length);
const ARROW = { u: "↑", d: "↓", l: "←", r: "→" } as const;
const MARK = { start: "S", goal: "G", bad: "~", wall: "█", new: "*" } as const;

export function diagramLines(d: Diagram): string[] {
  switch (d.type) {
    case "loop":
      return d.arrows.map((a) => a.dir === "a->b" ? `${d.a} ──${a.label}──▶ ${d.b}` : `${d.a} ◀──${a.label}── ${d.b}`);
    case "grid": {
      const out: string[] = [];
      for (let r = 0; r < d.rows; r++) {
        const row: string[] = [];
        for (let c = 0; c < d.cols; c++) {
          const cell = d.cells?.find((x) => x.r === r && x.c === c);
          const arrow = d.arrows?.find((x) => x.r === r && x.c === c);
          row.push(pad(cell?.kind ? MARK[cell.kind] : cell?.label ?? (arrow ? ARROW[arrow.dir] : String(r * d.cols + c + 1)), 3));
        }
        out.push("│ " + row.join("│ ") + "│");
      }
      return out;
    }
    case "graph": {
      const label = (id: string) => d.nodes.find((n) => n.id === id)?.label ?? id;
      const used = new Set(d.edges.flatMap((e) => [e.from, e.to]));
      return [...d.edges.map((e) => `${label(e.from)} ──${e.label ?? ""}──▶ ${label(e.to)}`), ...d.nodes.filter((n) => !used.has(n.id)).map((n) => n.label)];
    }
    case "cycle":
      return [d.steps.join(" → ") + " ↻"];
    case "table": {
      const rows = [d.head, ...d.rows];
      const w = d.head.map((_, c) => Math.max(...rows.map((r) => (r[c] ?? "").length)) + 2);
      const hl = d.highlight;
      const line = (r: string[], ri: number) => r.map((v, c) => pad(hl && hl[0] === ri - 1 && hl[1] === c ? `«${v}»` : v, w[c] + 2)).join("│ ");
      return [line(d.head, 0), w.map((x) => "─".repeat(x + 2)).join("┼─"), ...d.rows.map((r, i) => line(r, i + 1))];
    }
    case "curve": {
      const lo = Math.min(...d.points), hi = Math.max(...d.points), span = hi - lo || 1;
      return [d.points.map((p) => SPARK[Math.round(((p - lo) / span) * (SPARK.length - 1))]).join(""), d.label];
    }
    case "steps":
      return d.lines.map((l, i) => `${i + 1}. ${l.expr}   (${l.why})`);
  }
}

/** One sentence for screen readers. */
export function diagramAlt(d: Diagram): string {
  return `${d.type} diagram: ${diagramLines(d).join("; ")}`;
}
