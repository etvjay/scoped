# Building the structure

## Structure

- Semantic HTML first: `<header> <nav> <main> <section> <article> <footer>`, one `<h1>` per page, headings in order, real
  `<button>` for actions and `<a href>` for navigation, `<label>` for every field.
- One shared **nav and footer** per site, written once (a build step, a template or a small script) and reused. Changing it
  in one place must change it everywhere. Verify it on every page.
- A `<title>` and a meta description per page; `lang` on `<html>`; a viewport meta tag; a skip link as the first focusable element.
- A theme script **inline in `<head>`** that sets `data-theme` before first paint (storage, else system preference).

## Routing for static hosting

- A site that must work under any path or host uses **relative links** and either real files per page (`/docs/page.html`) or
  **hash routes** (`/app/#/freeze`) for an app. No server rewrite is needed then.
- Set `base: "./"` (or the equivalent) in the bundler so assets resolve from a subpath. Test it from a subpath.
- Redirects and headers go in the host's config file (for example `vercel.json`, `_headers`), kept in the repo.

## Styling

- Import the tokens file first. Use `var(--token)`; no raw colours, no magic sizes.
- Mobile first. Layouts use `grid` and `flex` with `minmax` and `clamp()`; test at 320, 390, 768, 1440.
- Never allow horizontal scroll on the page. A table or code block that is wide scrolls inside its own container.
- Images and video have width and height (or an aspect ratio) so nothing jumps. Use modern formats and lazy loading below the fold.
- Fonts: `font-display: swap`, a metric-matched fallback, preload the one or two that matter.

## Performance and weight

- Ship less JavaScript. Split code by route. Defer anything not needed for first paint (3D scenes, charts, wallets).
- Pause or skip heavy animation off-screen, under reduced motion, and on small devices.
- Measure: first load size, layout shift near zero, and "does the main action work before the heavy parts load".

## Security and privacy for a static site

- A `<meta http-equiv="Content-Security-Policy">` for what a meta tag can carry, and response headers for the rest
  (`frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`). Keep the policy as tight as the page allows.
- No secrets in client code or in the repo. Anything in the browser is public.
- Third-party scripts only when needed; pin versions; know what each can read.
- For flows that move money or change accounts: the page prepares the action and the **user's own wallet or session
  confirms it**; the page never holds credentials.

## Docs sites

- Generate pages from Markdown with a small build script, so content is edited as text. Make the build **fail on a broken
  internal link or a missing source file**.
- Pin generated reference pages to a source commit and print which commit.
- Give the site a search index and an `llms.txt` or similar plain index when machines will read it.
