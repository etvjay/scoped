---
name: web-ui-build
description: A reusable, stack-independent way to build, check, publish and keep a web UI - landing pages, docs sites and in-browser apps - for any product. Covers structure and routing for static hosting, responsive and accessible building from design tokens, task-first flows and the review-then-act pattern, the ladder of checks (types, tests, build, real-browser smoke, accessibility, link crawl, screenshots), preview-first deployment, and what to check after it is live. Includes tested scripts for a real-browser smoke run and a static server. Use when building or changing any web page or app, before publishing one, or when a UI must be verified. Pairs with design-system.
metadata:
  version: "1.0"
  scope: general
  companion: design-system
---

# Web UI build

How to take a UI from an idea to a published, checked site, whatever the framework. The look comes from the
[`design-system`](../design-system/SKILL.md) skill; this one is the build, the checks and the release.

## The seven rules

1. **Read the design system and the existing page before you write.** Match what is there. New values become tokens first.
2. **Build the task, not the page.** Start from what the visitor is trying to do, and make that path obvious, short and honest.
3. **Static first.** If it can be plain files (HTML, CSS, a small script) or a static build, do that. It hosts anywhere,
   works offline, and has the fewest ways to break. Use relative links and hash or file routes so it works under any path.
4. **Check in a real browser, at two widths, in both themes.** Not just unit tests. Look at the screenshots.
5. **Wait for the data a screen is built from** before you act on it, in the UI and in the tests. Most flaky UI checks are a
   click that happened before the data arrived.
6. **Publish to a preview first, then to the real address,** and check the live URL in a real browser after each.
7. **Say honestly what the UI does and does not do** (limits next to claims; who acts at each step).

## Build order

| Step | Do | Read |
|---|---|---|
| 1 | Write the page brief: the task, the one action, the sections, the states | [`../design-system/references/pages.md`](../design-system/references/pages.md) |
| 2 | Build the structure in semantic HTML with tokens | [`references/build.md`](references/build.md) |
| 3 | Add behaviour and the task flows | [`references/flows.md`](references/flows.md) |
| 4 | Run the check ladder after every meaningful change | [`references/verify.md`](references/verify.md) |
| 5 | Review the screenshots against [`../design-system/templates/ui-review.md`](../design-system/templates/ui-review.md) | |
| 6 | Publish to a preview, check, publish, check | [`references/publish.md`](references/publish.md) |

## Scripts (tested)

- [`scripts/ui-smoke.mjs`](scripts/ui-smoke.mjs): opens each path at each width and theme in a real browser; reports page errors,
  console errors, failed requests and HTTP errors, horizontal overflow, missing `<h1>`, `<main>`, `lang`, image alt, button and
  link names, and axe violations; saves a screenshot per view. Exit 1 on any problem.
- [`scripts/serve.mjs`](scripts/serve.mjs): a tiny static server for a built folder.
- Link crawl for a static site: `build-e2e/scripts/link-check.mjs`.
- Token and contrast checks: `design-system/scripts/`.

Needs Node, `playwright-core`, a Chromium, and (for the accessibility run) `axe-core`:

```bash
npm i playwright-core axe-core          # and make a Chromium available (PLAYWRIGHT_BROWSERS_PATH or `npx playwright install chromium`)
export AXE_CORE_PATH=$PWD/node_modules/axe-core/axe.min.js
node scripts/ui-smoke.mjs --dir ./dist --paths "/,/app/" --widths 1440,390 --themes light,dark --out shots
```

## When something is flaky

Find what the check depends on and wait for that: the element that shows the data, the text that says it loaded, a network idle
for the specific request, a state class. Do not add longer sleeps. If a public API rate-limits, retry with a bound and report
that it was transient.
