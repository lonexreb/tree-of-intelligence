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
<title>Tree of Intelligence</title>
<style>
@font-face{font-family:"IBM Plex Mono";src:url(data:font/woff2;base64,${font}) format("woff2");font-display:block}
${readFileSync("src/style.css", "utf8")}
${readFileSync("src/research.css", "utf8")}
${readFileSync("src/workbench.css", "utf8")}
</style></head>
<body><div id="root"></div><script type="module">${js}</script></body></html>`;

// ponytail: JSON.stringify instead of a hand-escaped template literal; same export, no escaping bugs.
mkdirSync("../server/src", { recursive: true });
writeFileSync("../server/src/widget_html.ts", `export const WIDGET_HTML = ${JSON.stringify(html)};\n`);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html); // local preview
console.log(`widget_html.ts: ${(html.length / 1024).toFixed(0)} KB (js ${(js.length / 1024).toFixed(0)} KB, font ${(font.length / 1024).toFixed(0)} KB)`);

const preview = await build({entryPoints:["src/preview.ts"], bundle:true, format:"esm", minify:true, write:false});
const previewJs = preview.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
writeFileSync("dist/preview.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Banyan — workbench comparison</title><style>body{margin:0;height:100dvh;display:flex;flex-direction:column;background:#111214;color:#b6beb4;font:11px ui-monospace,monospace}.preview-bar{display:flex;gap:12px;align-items:center;padding:6px 12px;border-bottom:1px solid #3a443b;flex-wrap:wrap}.preview-layouts{display:flex;gap:4px}.preview-layouts a{padding:4px 8px;color:inherit;text-decoration:none}.preview-layouts a[aria-current=page]{color:#e8c27a;background:#252c27}details{margin-left:auto}summary{cursor:pointer}#host-status{position:absolute;right:8px;top:36px;z-index:2;max-width:min(480px,95vw);padding:12px;background:#202721;border:1px solid #3a443b;line-height:1.6}iframe{display:block;width:100%;flex:1;min-height:0;border:0}</style><header class="preview-bar"><span>Local preview</span><nav class="preview-layouts" aria-label="Compare layouts"><a data-layout="compact" href="?layout=compact">Compact</a><a data-layout="studio" href="?layout=studio">Studio</a><a data-layout="focus" href="?layout=focus">Focus</a></nav><details><summary>Connection</summary><span id="host-status">Connecting to MCP…</span></details></header><iframe title="Tree of Intelligence workspace" sandbox="allow-scripts"></iframe><script type="module">${previewJs}</script></html>`);
