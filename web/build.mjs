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
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
</style></head>
<body><div id="root"></div><script type="module">${js}</script></body></html>`;

// ponytail: JSON.stringify instead of a hand-escaped template literal; same export, no escaping bugs.
mkdirSync("../server/src", { recursive: true });
writeFileSync("../server/src/widget_html.ts", `export const WIDGET_HTML = ${JSON.stringify(html)};\n`);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html); // local preview
console.log(`widget_html.ts: ${(html.length / 1024).toFixed(0)} KB (js ${(js.length / 1024).toFixed(0)} KB, font ${(font.length / 1024).toFixed(0)} KB)`);
