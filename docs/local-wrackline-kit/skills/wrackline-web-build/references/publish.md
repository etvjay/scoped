# Publish and check

## The checks

Run the ones for the surfaces you touched. All are read-only.

| Check | Command | Covers |
|---|---|---|
| Token sync and no colour literals | `node .kiro/skills/wrackline-design-system/scripts/check-tokens.mjs` | landing, docs, moodboard (the published `app/` is skipped: it has its own styles) |
| Themes | `node .kiro/skills/wrackline-web-build/scripts/verify-theme.mjs` | every site page in dark and light at 1440 and 390 px: no flash, persistence, CSP, overflow, axe, nav fit 861 to 1100 px |
| Footer and nav | `node .kiro/skills/wrackline-web-build/scripts/verify-footer.mjs` | footer links, nav menus by mouse and keyboard, motion and reduced motion |
| App unit tests | `cd apps/web && npx vitest run` | pages, the write path, the safety rules |
| App browser smoke | `cd apps/web && npm run build && node scripts/browser-smoke.mjs dist` (add `SMOKE_ROOT=<repo with docs/moodboard>` for the published copy) | every route with axe at 1440 and 390, a guarded write, the CSP, the wallet list |
| Docs build | `node docs/moodboard/docs/build.mjs` | broken `page:` and `src:` links fail the build |
| Screenshots | `node .kiro/skills/wrackline-web-build/scripts/shoot-landing.mjs <repo> <out.png> <selector> [width] [scroll]` and `shoot-app.mjs <apps/web/dist> <outdir> [routes] [width]` | look at what you built |

The Playwright scripts need `playwright-core` (and `axe-core` for the verify scripts) installed where Node can
resolve them, a Chromium (`PLAYWRIGHT_BROWSERS_PATH`), and `AXE_CORE_PATH` if axe is not in `node_modules`.

## Republish

Everything now lives on `main`. Work on a branch from `main`, open the pull request with `gh api repos/{owner}/{repo}/pulls`
(the `gh pr` commands do not work in the sandbox), merge it, then deploy.

1. **App:** `cd apps/web && npm run build`, run the unit tests and the smoke test, then replace `docs/moodboard/app/` with
   `apps/web/dist/` (delete `*.map`) and run the smoke test again with `SMOKE_ROOT=<repo>`.
2. **Docs:** edit `docs/moodboard/docs/content/**`, run `node docs/moodboard/docs/build.mjs`. `SOURCE.commit` in
   `build.mjs` is a commit on `main` that the generated pages describe. Keep install snippets on the npm commands
   (`npm i @wrackline/sdk viem`, `npx -y @wrackline/mcp`, `npx -y @wrackline/api`).
3. **Landing:** edit `docs/moodboard/landing/index.html`, then run the checks above.
4. **Deploy (Vercel, static):** the site is `docs/moodboard`, served by the root `vercel.json` (no build step, `/` redirects
   to `/landing/`, the app's security headers). From a clean clone of `main`:
   `VERCEL_TOKEN=<token> npx vercel@latest deploy --prod --yes --name wrackline`. The token is the owner's: pass it in the
   environment only, never write it to a file, and have the owner revoke it afterwards. The live site is
   https://wrackline-rosy.vercel.app. Check it in a real browser after every deploy (landing, app, docs, no console errors).
5. **Wording gate:** read `wrackline-design-system/references/writing.md` before changing any text a visitor reads.

## Making the demo video

The video is built with HyperFrames (HTML, GSAP, rendered by headless Chrome) with a local voice. See
[`video.md`](video.md).
