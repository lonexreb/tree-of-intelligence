// Bundles the widget into one self-contained HTML doc (inline JS + inline font, no network).
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const out = await build({
  entryPoints: ["src/main.tsx"],
  bundle: true,
  format: "esm",
  jsx: "automatic",
  minify: true,
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const font = readFileSync("node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2").toString("base64");

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Banyan Tree</title>
<style>
@font-face{font-family:"IBM Plex Mono";src:url(data:font/woff2;base64,${font}) format("woff2");font-display:block}
html,body{margin:0;background:#111214;color:#d7d2c8;font-family:"IBM Plex Mono",monospace}
canvas{display:block}
.msg{margin:0;padding:16px;font-size:13px;color:#8d8a85}
.pop{position:absolute;left:12px;bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;max-width:calc(100% - 48px);padding:8px 12px;background:#16181b;border:1px dashed #e8c27a;border-radius:6px;font-size:12px}
.pop span{color:#e8c27a}.pop a{color:#fff0c2}
.pop button{background:none;border:0;color:#8d8a85;font:inherit;cursor:pointer}
.grid{padding:12px 14px;font-size:12px;max-height:480px;overflow:auto;box-sizing:border-box}
.grid pre{margin:0;font:inherit;white-space:pre}
.row{display:block;width:100%;padding:0;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .6s}
.row:hover,.row:focus-visible{background:#1b1d20}.row.glow{background:#3a2f17;box-shadow:0 0 12px #ffd18066}
.mark{color:#e8c27a}
.act{background:#1b1d20;border:1px solid #3a3d42;border-radius:4px;color:#fff0c2;font:inherit;font-size:12px;padding:3px 8px;cursor:pointer}
.act:hover{border-color:#e8c27a}.act:disabled{opacity:.5;cursor:default}
.grid>.act{margin-top:10px}
.head{margin-bottom:10px}.head span,.yr{color:#e8c27a}
.card{border:1px dashed #3a3d42;border-radius:6px;padding:12px;min-height:140px}
.card h3{margin:6px 0;font-size:14px;color:#e8e6e3}.card p{margin:6px 0;line-height:1.5}
.badge{color:#66bb6a;text-transform:uppercase;font-size:10px;letter-spacing:.08em}
.math{background:#0b0c0d;padding:8px;color:#fff0c2;overflow:auto}
.ans{color:#ffd180}
.nav{display:flex;gap:6px;align-items:center;margin-top:10px;flex-wrap:wrap}
.nav button:not(.act){background:none;border:0;color:#8d8a85;font:inherit;cursor:pointer}.nav button:disabled{opacity:.3}
.dot.on{color:#ffd180!important}
.band{margin-bottom:10px}.rule{color:#a1887f}
.prow{display:flex;gap:8px;align-items:center;padding:3px 0}.prow .t{flex:1}
.search{display:flex;gap:6px;margin-bottom:10px}
.search input{flex:1;background:#0b0c0d;border:1px solid #3a3d42;border-radius:4px;color:inherit;font:inherit;padding:5px 8px}
@media (prefers-reduced-motion:reduce){.row{transition:none}}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
</style></head>
<body><div id="root"></div><script type="module">${js}</script></body></html>`;

// ponytail: JSON.stringify instead of a hand-escaped template literal; same export, no escaping bugs.
mkdirSync("../server/src", { recursive: true });
writeFileSync("../server/src/widget_html.ts", `export const WIDGET_HTML = ${JSON.stringify(html)};\n`);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html); // local preview
console.log(`widget_html.ts: ${(html.length / 1024).toFixed(0)} KB (js ${(js.length / 1024).toFixed(0)} KB, font ${(font.length / 1024).toFixed(0)} KB)`);
