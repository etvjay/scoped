# Accessibility

Check on the real page, with tools, in both themes at 1440 and 390 px. Aim for **zero automated violations** and a manual pass.

## Automated

- Run an engine such as axe-core in a real browser on every route (the companion skill's `ui-smoke.mjs` does).
- Run the colour contrast script on every text and background pair in the tokens.
- Check there is no horizontal overflow at 320, 390, 768 and 1440 px.

## Manual (ten minutes)

| Check | Pass when |
|---|---|
| Keyboard only | Every control is reachable and operable; the order follows the visual order; there is a skip link |
| Focus | A visible ring on every focused control, passing 3:1 |
| Landmarks and headings | One `<h1>`; `<header> <nav> <main> <footer>`; headings do not skip levels |
| Names | Every control has an accessible name; icons have labels; images have alt text or are marked decorative |
| Forms | Labels are real; errors are linked with `aria-describedby`; required is stated in words |
| Live updates | Status changes are announced with `aria-live="polite"`; dialogs move and return focus |
| Zoom | 200 percent zoom and large text do not break the layout |
| Motion | `prefers-reduced-motion` stops ambient animation; a visible calm switch exists |
| Colour | Information survives in greyscale |
| Targets | Touch targets are at least 44 px where possible and never below 24 px |

## Common fixes

- Small coloured text fails: use the `-ink` token, or a darker surface.
- A card that is a link: make the heading the link and stretch it with CSS, not a wrapper `div`.
- A menu: a `<button aria-expanded aria-controls>`, not a hover.
- A status that was colour-only: add a shape and a word.
- A tab set: `role="tablist"`, arrow keys to move, `aria-selected`, and one tab stop.
- A moving hero: pause off-screen and under reduced motion; keep the static frame meaningful.
