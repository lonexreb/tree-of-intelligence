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
writeFileSync("dist/preview.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tree of Intelligence — MCP test host</title><style>body{margin:0;background:#e9eee7;font:12px system-ui}header{padding:12px 20px}iframe{display:block;width:100%;height:calc(100dvh - 44px);border:0}</style><header id="host-status">Connecting to MCP…</header><iframe title="Tree of Intelligence workspace" sandbox="allow-scripts"></iframe><script type="module">${previewJs}</script></html>`);
