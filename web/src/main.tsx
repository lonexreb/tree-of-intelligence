import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Grid } from "./ascii/grid";
import { growBanyan } from "./ascii/tree";

const CW = 9, CH = 16, ROWS = 28; // 28 rows * 16 px = 448 px, leaves room for the legend under 480

function Banyan() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const cols = Math.max(48, Math.floor(canvas.parentElement!.clientWidth / CW));
    const grid = new Grid(canvas, cols, ROWS, CW, CH);
    const tree = growBanyan(7, cols, ROWS);
    tree.cells.forEach((c, i) => c && grid.set(i % cols, Math.floor(i / cols), c.ch, c.color));
    document.fonts.load(grid.font).finally(() => grid.draw());
  }, []);
  return (
    <>
      <canvas ref={ref} aria-hidden="true" />
      <p className="sr-only">Banyan tree. No lineage loaded.</p>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Banyan />);
