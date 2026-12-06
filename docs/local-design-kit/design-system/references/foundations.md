# Foundations

## Brand in one paragraph

Write four lines before any token: **who it is for**, **the feeling** (three adjectives), **what it is not** (two things to
avoid), and **one idea** that every screen should serve. If you cannot, ask the owner. Avoid generic "AI-looking" defaults:
purple gradients, glassmorphism everywhere, stock icons in circles, five fonts. Premium usually means restraint.

## Colour

- **Neutrals** (5 to 7 steps per theme): canvas, surface, card, line, text, text-2, text-3. These are 90 percent of the page.
- **Pops** (3 to 6 hues): vivid colours for status and actions: success, warning, danger, info, accent. Use them for fills,
  dots, rings and big numbers.
- **Ink variants** of each pop, darker, for small text on light surfaces so it clears 4.5:1. Name them `--green-ink`.
- **Semantic aliases** on top (`--ok`, `--warn`, `--bad`) so a hue change is one edit.
- **Rule: colour only as pops.** Large areas of saturated colour are rare and deliberate.
- **Status uses shape too:** a dot, a square, a triangle, a tick. Never colour alone.
- **Contrast targets:** body text 4.5:1; large text (24 px, or 19 px bold) and UI components 3:1; focus rings 3:1 against
  both the element and the background.

## Themes

- Tokens are defined under `:root` (light) and `[data-theme="dark"]` (or the reverse), the same names in both.
- An inline script in `<head>` sets the attribute before first paint (from storage, else the system preference) so there is no flash.
- The switch is a real button with `aria-pressed`, the choice persists, and a second tab follows it.
- Every image, chart and illustration is checked in both themes.

## Type

- One family for UI (variable if possible) and, if needed, one mono for code and ids. Two families maximum.
- A scale of 6 to 8 sizes from tokens (`--text-xs` ... `--text-4xl`), line-heights per size, 400/500/600/700 weights only.
- Headlines can be two-tone (grey kicker line, white title) for rhythm. Keep line length near 60 to 75 characters.
- Load fonts with `font-display: swap` and a **metric-matched fallback** so the layout does not shift when they arrive.
  Verify layout shift stays near zero.

## Space, shape, depth

- A spacing scale on a 4 or 8 px grid (`--space-1` ... `--space-9`). Padding and gaps come from it.
- Two or three radii (small control, card, pill). Be consistent.
- Elevation is a few shadows and a border. In dark themes use borders and surface steps more than shadows.

## Motion

- Tokens for duration (`--dur-fast` 90 ms, `--dur` 180 ms, `--dur-slow` 280-520 ms) and 2 or 3 easings.
- Motion explains change: where something came from, what it became. It never blocks reading.
- **Respect `prefers-reduced-motion`** and offer a visible "calm" toggle for ambient animation. Pause off-screen animation.
- One animation library owns each job (CSS for state changes, a timeline library for sequences, canvas or WebGL for scenes).
  Do not mix two libraries on the same element.
- No animation moves layout (animate transform and opacity).

## What to put where

| Token group | Examples |
|---|---|
| Colour | `--canvas --surface --card --line --text --text-2 --accent --ok --warn --bad --*-ink` |
| Type | `--font-sans --font-mono --text-sm --text-md --text-xl --lh-tight --lh-body` |
| Space | `--space-1 ... --space-9` |
| Shape | `--radius-s --radius-m --radius-pill` |
| Depth | `--shadow-1 --shadow-2 --ring` |
| Motion | `--dur-fast --dur --dur-slow --ease-out --ease-in-out` |
