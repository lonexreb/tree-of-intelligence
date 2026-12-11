import { build } from "esbuild";
import { copyFile, mkdir, cp } from "node:fs/promises";
const outdir = "../plugin/tree-of-intelligence/dist";
await mkdir(outdir, { recursive: true });
await build({ entryPoints: ["src/index.ts"], bundle: true, platform: "node", format: "cjs", target: "node24", outfile: `${outdir}/server.cjs`, loader: { ".md": "text" } });
await build({ entryPoints: ["src/public-http.ts"], bundle: true, platform: "node", format: "cjs", target: "node24", outfile: "dist/public-http.cjs", loader: { ".md": "text" } });
await copyFile("../web/dist/preview.html", `${outdir}/preview.html`);

await cp("../plugin/skills", "../plugin/tree-of-intelligence/skills", { recursive: true });
