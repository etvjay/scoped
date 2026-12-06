#!/usr/bin/env node
// WCAG 2.x contrast ratio.
//   node contrast.mjs "#ffffff" "#767676"            one pair: ratio and AA/AAA results
//   node contrast.mjs pairs.json                      many pairs
// pairs.json: [{"name":"body on card","fg":"#141414","bg":"#FFFFFF","large":false}, ...]  (large: 24px+, or 19px+ bold)
// Accepts #rgb, #rrggbb, rgb(r,g,b). Alpha colours must be flattened onto their background first (not handled).
// Thresholds: AA normal 4.5, AA large and UI components 3, AAA normal 7, AAA large 4.5. Exit 1 if any pair fails AA.
import { readFileSync, existsSync } from "node:fs";

function parse(c) {
  c = c.trim();
  let m = c.match(/^#([0-9a-f]{3})$/i); if (m) return [...m[1]].map((x) => parseInt(x + x, 16));
  m = c.match(/^#([0-9a-f]{6})$/i); if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = c.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i); if (m) return [+m[1], +m[2], +m[3]];
  throw new Error("cannot parse colour: " + c);
}
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const ratio = (a, b) => { const [x, y] = [lum(parse(a)), lum(parse(b))]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const args = process.argv.slice(2);
if (!args.length) { console.error("usage: contrast.mjs <fg> <bg>  |  contrast.mjs pairs.json"); process.exit(2); }
const pairs = args.length === 1 && existsSync(args[0]) ? JSON.parse(readFileSync(args[0], "utf8")) : [{ name: `${args[0]} on ${args[1]}`, fg: args[0], bg: args[1], large: false }];
let fail = 0;
for (const p of pairs) {
  const r = ratio(p.fg, p.bg), aa = r >= (p.large ? 3 : 4.5), aaa = r >= (p.large ? 4.5 : 7);
  if (!aa) fail++;
  console.log(`${aa ? "PASS" : "FAIL"}  ${r.toFixed(2)}:1  ${p.large ? "large" : "normal"}  AA ${aa ? "yes" : "NO"}  AAA ${aaa ? "yes" : "no"}  ${p.name ?? ""}`);
}
process.exit(fail ? 1 : 0);
