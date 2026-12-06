---
name: design-system
description: A reusable, stack-independent way to create, apply and keep a design system for any product - tokens (colour, type, space, motion) with dark and light themes, colour and contrast rules, components and their states, accessibility, plain-language UI writing, page structure, and a decision log, with scripts that check token sync and contrast. Use when starting a UI from nothing, when a product has no consistent look, when adding a page or component, when reviewing a UI, or when someone approves or rejects a design decision. Pairs with web-ui-build.
metadata:
  version: "1.0"
  scope: general
  companion: web-ui-build
---

# Design system

A design system is a **small set of decisions, written down once, that every page reads from.** The point is that a new page
looks like the old ones without anyone remembering how. Keep it small, keep it checked, keep it honest.

## The seven rules

1. **Tokens are the only source of values.** Colour, type, spacing, radius, shadow and motion live in named tokens. Pages use
   `var(--name)`; they never contain a raw colour or size that is not a token. A script enforces it.
2. **Two themes from day one** (dark and light), switched by one attribute, with no flash on load and the choice remembered.
3. **Colour is meaning, not decoration.** A few neutrals carry the page; a few vivid colours mark status and action. Small
   text uses the darker "ink" variant of a colour so it passes contrast. Colour is never the only signal: add a shape, icon or word.
4. **Every component has all its states** (default, hover, focus-visible, active, disabled, loading, empty, error, success) and
   is usable by keyboard.
5. **Accessibility is a check, not a hope.** Contrast, focus, labels, landmarks, target sizes and reduced motion are verified
   by tools on the real page, at desktop and phone width.
6. **Words are part of the system.** Plain, concrete, one term per concept, and every flow says who acts and what is automatic.
7. **Every decision is logged with who approved it.** When someone approves or rejects a design choice, write it down so it
   is not reopened by accident or lost.

## Start from nothing, in this order

| Step | You produce | Read |
|---|---|---|
| 1 | The brand in a paragraph: who it is for, the feeling, three words, two things it is not | [`references/foundations.md`](references/foundations.md) |
| 2 | `tokens.css` from the starter, edited to the brand, with both themes | [`templates/tokens.css`](templates/tokens.css) |
| 3 | Type scale, spacing scale, radius, elevation, motion tokens | [`references/foundations.md`](references/foundations.md) |
| 4 | The first components with every state | [`references/components.md`](references/components.md) |
| 5 | Page types and the navigation | [`references/pages.md`](references/pages.md) |
| 6 | Writing rules for labels, errors, empty states and flows | [`references/writing.md`](references/writing.md) |
| 7 | The checks wired in: token sync, contrast, accessibility | [`references/accessibility.md`](references/accessibility.md), [`scripts/`](scripts/) |
| 8 | The decision log | [`templates/decisions.md`](templates/decisions.md) |

## Apply it to an existing UI

1. Inventory the raw values already in use (`grep` colours, font sizes, spacings) and group them.
2. Pick the smallest set of tokens that covers them; map each old value to a token; change the biggest offenders first.
3. Run the token check until clean. Run the contrast check on every text/background pair. Fix failures with the ink variant or
   a darker surface, not by lowering the threshold.
4. Review in a real browser at 1440 and 390 px in both themes; read the screenshots.

## Reviewing a UI against the system

Use [`templates/ui-review.md`](templates/ui-review.md). Report findings by severity: (1) cannot use it, (2) misleads, (3)
inconsistent with the system, (4) looks off, (5) neater. Fix in that order.

## Scripts

- [`scripts/check-tokens.mjs`](scripts/check-tokens.mjs): every `var(--x)` used is defined; no colour literals outside token
  blocks; dark and light define the same set of tokens.
- [`scripts/contrast.mjs`](scripts/contrast.mjs): WCAG contrast ratio of two colours, or of every foreground/background pair in a
  small JSON file, with AA and AAA results.

Needs only Node. The browser-based accessibility check is in the companion skill `web-ui-build`.
