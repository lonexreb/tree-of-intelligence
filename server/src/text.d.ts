// Skill files are bundled as text (esbuild loader / wrangler Text rule).
declare module "*.md" { const text: string; export default text; }
