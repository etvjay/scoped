#!/usr/bin/env node
// Real-browser smoke check for any web UI. For each path at each width it reports:
//   page errors, console errors, failed requests, HTTP errors, horizontal overflow, missing <h1>/<main>/lang,
//   images without alt, buttons and links without a name, and (if axe is available) accessibility violations.
// It saves a screenshot per page and width so you can LOOK at them.
//
//   node ui-smoke.mjs --dir ./dist --paths "/,/about.html"            serve a built folder and check it
//   node ui-smoke.mjs --url https://example.com --paths "/,/app/"     check a live site
// Options: --widths 1440,390   --themes light,dark   --out ./shots   --wait 1500   --axe /path/to/axe.min.js
//   --ignore "pattern1,pattern2"   substrings of console/network messages to ignore (for example a known third-party)
// Needs: playwright-core and a Chromium (PLAYWRIGHT_BROWSERS_PATH, or `npx playwright install chromium`).
// Axe: set AXE_CORE_PATH or --axe to node_modules/axe-core/axe.min.js. Without it the accessibility run is skipped and reported.
// Exit 0 if no problems, 1 otherwise, 2 for usage.
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { serve } from "./serve.mjs";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg("dir"), url0 = arg("url");
if (!dir && !url0) { console.error('usage: ui-smoke.mjs (--dir <built dir> | --url <base url>) --paths "/,/x" [--widths 1440,390] [--themes light,dark] [--out shots] [--axe path] [--wait ms] [--ignore a,b]'); process.exit(2); }
const paths = arg("paths", "/").split(",").map((s) => s.trim()).filter(Boolean);
const widths = arg("widths", "1440,390").split(",").map(Number);
const themes = arg("themes", "").split(",").filter(Boolean);
const out = arg("out", "ui-smoke-shots"), wait = Number(arg("wait", 1500));
const ignore = arg("ignore", "").split(",").filter(Boolean);
const axePath = arg("axe", process.env.AXE_CORE_PATH);
const axeSrc = axePath && existsSync(axePath) ? readFileSync(axePath, "utf8") : null;
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright-core")); } catch { console.error("playwright-core is not installed here: npm i playwright-core, and make a Chromium available"); process.exit(2); }

mkdirSync(out, { recursive: true });
const server = dir ? await serve(dir) : null;
const base = (server?.url ?? url0).replace(/\/$/, "");
const browser = await chromium.launch();
const problems = []; let checked = 0;
const noted = (m) => !ignore.some((i) => m.includes(i));

for (const theme of themes.length ? themes : [null]) {
  for (const w of widths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme ?? "light" });
    if (theme) await ctx.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch {} const set = () => document.documentElement && document.documentElement.setAttribute("data-theme", t); set(); document.addEventListener("readystatechange", set); }, theme);
    for (const path of paths) {
      const page = await ctx.newPage(); const tag = `${path} @${w}${theme ? " " + theme : ""}`; const errs = [];
      page.on("pageerror", (e) => errs.push("page error: " + e.message.split("\n")[0]));
      page.on("console", (m) => { if (m.type() === "error" && noted(m.text())) errs.push("console error: " + m.text().slice(0, 140)); });
      page.on("requestfailed", (r) => { const m = `request failed: ${r.url().slice(0, 100)}`; if (noted(m)) errs.push(m); });
      page.on("response", (r) => { if (r.status() >= 400 && noted(r.url())) errs.push(`HTTP ${r.status()}: ${r.url().slice(0, 100)}`); });
      try {
        await page.goto(base + path, { waitUntil: "load", timeout: 45000 }); await page.waitForTimeout(wait);
        const facts = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          h1: document.querySelectorAll("h1").length, main: document.querySelectorAll("main, [role=main]").length, lang: document.documentElement.lang,
          noAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
          noName: [...document.querySelectorAll("button, a[href]")].filter((e) => !(e.getAttribute("aria-label") || e.textContent.trim() || e.querySelector("img[alt]:not([alt=''])") || e.getAttribute("title"))).length,
        }));
        if (facts.overflow > 0) errs.push(`horizontal overflow of ${facts.overflow}px`);
        if (facts.h1 !== 1) errs.push(`${facts.h1} <h1> elements (want 1)`);
        if (!facts.main) errs.push("no <main> landmark");
        if (!facts.lang) errs.push("<html> has no lang");
        if (facts.noAlt) errs.push(`${facts.noAlt} image(s) without an alt attribute`);
        if (facts.noName) errs.push(`${facts.noName} button/link(s) with no accessible name`);
        if (axeSrc) {
          await page.evaluate(axeSrc);
          const res = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id} (${v.impact}, ${v.nodes.length} node${v.nodes.length > 1 ? "s" : ""})`));
          res.forEach((v) => errs.push("axe: " + v));
        }
        await page.screenshot({ path: join(out, `${path.replace(/[^\w]+/g, "_") || "root"}-${w}${theme ? "-" + theme : ""}.png`) });
      } catch (e) { errs.push("could not load: " + e.message.split("\n")[0]); }
      checked++; errs.forEach((e) => problems.push(`${tag}: ${e}`)); console.log(`${errs.length ? "FAIL" : "ok  "}  ${tag}${errs.length ? "  (" + errs.length + ")" : ""}`);
      await page.close();
    }
    await ctx.close();
  }
}
await browser.close(); await server?.close();
console.log(`\nchecked ${checked} page view(s); accessibility run ${axeSrc ? "on" : "SKIPPED (no axe)"}; screenshots in ${out}/`);
if (problems.length) { console.log(problems.join("\n")); console.log(`\n${problems.length} problem(s)`); process.exit(1); }
console.log("no problems");
