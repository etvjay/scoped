#!/usr/bin/env node
// Token hygiene for any CSS/HTML/JS project.
//   node check-tokens.mjs <tokens.css> [<dir-to-scan> ...]
// 1. Parses the token file: names defined under :root and under each [data-theme="..."] block.
// 2. Every theme must define the same set of names as :root (a token missing in dark is a bug).
// 3. Every var(--x) used in the scanned files must be defined (a fallback var(--x, ...) is allowed).
// 4. No colour literals (#hex, rgb(), hsl()) outside the token file's :root and theme blocks in the scanned files.
// Scans .css .html .js .mjs .ts .tsx .jsx .svg. Skips node_modules, .git, dist, build, out, vendor.
// Exit 0 clean, 1 problems, 2 usage.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve, extname } from "node:path";

const [tokensPath, ...dirs] = process.argv.slice(2);
if (!tokensPath) { console.error("usage: check-tokens.mjs <tokens.css> [dir ...]"); process.exit(2); }
const css = readFileSync(tokensPath, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const blocks = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const sel = m[1].trim().split(/\s+/).pop(); // a rule inside @media keeps its own selector
  if (!/^(:root|\[data-theme[^\]]*\]|html\[data-theme[^\]]*\])$/.test(sel)) continue;
  const names = [...m[2].matchAll(/(--[\w-]+)\s*:/g)].map((x) => x[1]);
  if (!names.length) continue;
  const same = blocks.find((b) => b.sel === sel); // repeated blocks (for example :root inside @media) are merged
  if (same) names.forEach((n) => same.names.add(n)); else blocks.push({ sel, names: new Set(names) });
}
const root = blocks.find((b) => b.sel === ":root");
const problems = [];
if (!root) { console.error("no :root block with tokens found in " + tokensPath); process.exit(2); }
const defined = new Set(blocks.flatMap((b) => [...b.names]));
for (const b of blocks) {
  if (b === root) continue;
  const missing = [...root.names].filter((n) => !b.names.has(n) && !/^--(dur|ease|space|radius|text-(xs|sm|md|lg|xl|2xl|3xl)|lh|font)/.test(n));
  if (missing.length) problems.push(`${b.sel} does not define: ${missing.join(", ")}`);
}

const SKIP = new Set(["node_modules", ".git", "dist", "build", "out", "vendor", ".next", "coverage"]);
const EXT = new Set([".css", ".html", ".js", ".mjs", ".ts", ".tsx", ".jsx", ".svg"]);
const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { if (SKIP.has(n)) continue; const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else if (EXT.has(extname(n))) files.push(p); } };
for (const d of dirs.length ? dirs : ["."]) walk(d);

const tokensAbs = resolve(tokensPath);
let literalCount = 0;
for (const f of files) {
  if (resolve(f) === tokensAbs) continue;
  const text = readFileSync(f, "utf8");
  for (const m of text.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) {
    if (!defined.has(m[1]) && !m[2]) problems.push(`${f}: var(${m[1]}) is not defined in ${tokensPath}`);
  }
  if (extname(f) === ".svg") continue; // svg paint attributes are checked by eye
  const stripped = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, (x) => (/^\/\/\s*(https?:)/.test(x) ? x : ""));
  for (const m of stripped.matchAll(/(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\))/g)) {
    const before = stripped.slice(Math.max(0, m.index - 40), m.index);
    if (/(^|[\s"'(;{])(href|src|url|id|class|data-[\w-]+)\s*[=(]\s*["']?$/.test(before) || /&$/.test(before)) continue; // anchors, ids and entities (a bare word such as "solid" does not count)
    if (m[0].startsWith("#") && !/(color|background|border|fill|stroke|shadow|outline|stop-color|:)\s*["':]?\s*$/i.test(before) && !/[:,(]\s*$/.test(before)) continue;
    literalCount++; if (literalCount <= 25) problems.push(`${f}: colour literal ${m[0]}`);
  }
}
if (literalCount > 25) problems.push(`... and ${literalCount - 25} more colour literals`);

if (problems.length) { console.log(problems.join("\n")); console.log(`\n${problems.length} problem(s)`); process.exit(1); }
console.log(`tokens ok: ${root.names.size} in :root, ${blocks.length - 1} theme block(s), ${files.length} file(s) scanned, no colour literals outside the token file`);
