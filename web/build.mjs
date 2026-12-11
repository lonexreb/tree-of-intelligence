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
const publicPage = `<!doctype html>
<html lang="en" data-public-host>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tree of Intelligence · Live citation tree</title>
<style>
body{margin:0;display:flex;flex-direction:column;height:100dvh;background:#e9eee7;color:#10241e;font:16px system-ui}
header,form,footer{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem .85rem}
header{padding:10px 20px}footer{padding:5px 20px;font-size:.8rem}
input,button{font:inherit}a{color:#214734}
iframe{display:block;width:100%;flex:1;min-height:0;border:0}
</style>
</head>
<body>
<header><form id="paper-form"><label for="paper">Paper title, arXiv ID or DOI</label><input id="paper" type="search" required><button type="submit">Trace paper</button></form><span id="host-status" role="status">Connecting to the citation tree…</span></header>
<iframe title="Interactive paper citation tree" sandbox="allow-scripts"></iframe>
<footer><a href="/support.html">Support</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a></footer>
<script type="module">${previewJs}</script>
</body>
</html>`;
writeFileSync("../public/index.html", publicPage);
writeFileSync("../public/paper-tree.html", publicPage);
writeFileSync("dist/preview.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tree of Intelligence — MCP test host</title><style>body{margin:0;background:#e9eee7;font:12px system-ui}body{height:100dvh;display:flex;flex-direction:column}header{padding:12px 20px}nav{display:flex;gap:8px;flex-wrap:wrap;padding:0 20px 10px}nav a{color:#27382f;border:1px solid #c7d2c7;border-radius:6px;padding:6px 10px;text-decoration:none}nav a[aria-current=page]{background:#27382f;color:white}iframe{display:block;width:100%;flex:1;min-height:0;border:0}</style><header id="host-status">Connecting to MCP…</header><nav aria-label="Sample views"><a href="/?fixture=trace">Trace</a><a href="/?fixture=cards">Cards</a><a href="/?fixture=roadmap">Roadmap</a><a href="/?fixture=path">Path</a><a href="/?fixture=tree">Papers</a></nav><iframe title="Tree of Intelligence workspace" sandbox="allow-scripts"></iframe><script type="module">${previewJs}</script></html>`);
