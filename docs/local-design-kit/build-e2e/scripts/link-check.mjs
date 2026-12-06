#!/usr/bin/env node
// Crawl a static site from one HTML file and report links and assets that do not resolve on disk.
// Usage: node link-check.mjs <site-root-dir> [start-file]     (default start: index.html)
// Follows local href/src in .html files; ignores http(s):, mailto:, data:, javascript: and in-page anchors.
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, normalize } from "node:path";
const ROOT = process.argv[2]; if (!ROOT) { console.error("usage: link-check.mjs <site-root-dir> [start-file]"); process.exit(2); }
const start = process.argv[3] ?? "index.html";
const seen = new Set(), bad = [], q = [start];
while (q.length) {
  const f = q.shift(); if (seen.has(f)) continue; seen.add(f);
  if (!existsSync(join(ROOT, f))) { bad.push(`(start) ${f}`); continue; }
  const html = readFileSync(join(ROOT, f), "utf8");
  for (const m of html.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) {
    const u = m[1];
    if (/^(https?:|mailto:|data:|javascript:|\/\/)/.test(u)) continue;
    let p = u.startsWith("/") ? u.slice(1) : normalize(join(dirname(f), u));
    const full = join(ROOT, p);
    if (p.endsWith("/") || (existsSync(full) && statSync(full).isDirectory())) p = join(p, "index.html");
    if (!existsSync(join(ROOT, p))) bad.push(`${f} -> ${u}`);
    else if (p.endsWith(".html")) q.push(p);
  }
}
console.log(`pages ${seen.size}, broken ${bad.length}`);
if (bad.length) { console.log(bad.slice(0, 30).join("\n")); process.exit(1); }
