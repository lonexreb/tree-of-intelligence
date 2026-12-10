import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
const outdir = "../plugin/tree-of-intelligence/dist";
await mkdir(outdir, { recursive: true });
await build({ entryPoints: ["src/index.ts"], bundle: true, platform: "node", format: "cjs", target: "node24", outfile: `${outdir}/server.cjs` });
await copyFile("../web/dist/preview.html", `${outdir}/preview.html`);
