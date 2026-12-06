# Components

A component spec answers: what is it for, what does it look like, what are all its states, how is it used by keyboard and
screen reader, and what must it never do. Use [`../templates/component-spec.md`](../templates/component-spec.md).

## The minimum set

Button (primary, secondary, quiet, danger), link, input and field (label, hint, error), select, checkbox, radio card,
switch, card, status pill, badge, table, tabs, accordion (use native `<details>` where possible), dialog, toast, tooltip,
progress and spinner, empty state, stepper or timeline, nav, footer.

## States every interactive component has

default, hover, **focus-visible** (a ring that passes 3:1 and is never removed), active, disabled (still readable, explains
why when it matters), loading, error, success. Test each by keyboard.

## Patterns that earned their place

- **Field:** visible label above, hint below in the muted colour, error replaces the hint in the danger colour with an icon
  and text. `aria-describedby` points at the hint or error. Never use a placeholder as a label.
- **Status pill:** a coloured shape plus a word ("Frozen", "Paid automatically"). Colour alone is not enough.
- **Timeline of a process:** each step shows its state (done, now, waiting, skipped) and **who acts** as a small badge ("You
  sign", "The payer signs", "Automatic", "One click, any account"). The one automatic step is the only green badge.
  Steps are an ordered list with `aria-current="step"` on the current one.
- **Who is who:** when a form fills roles from the signed-in user, show a box listing each role and who fills it. Nothing is
  filled in silently; say how many actions the user will have to confirm.
- **Review, then act:** for anything with a cost or no undo: build the action, show a plain-words summary of it, validate or
  simulate it, and only then ask for the final confirm. If the inputs change after the review, mark the review stale and
  disable the confirm until it is redone. Wait for the data a review is built from (balances, rates) before enabling it.
- **Async work:** show the state (queued, running, waiting for the network, done, failed), a way to retry, and what is safe
  to leave. Poll quietly; announce changes with `aria-live="polite"`.
- **Empty, loading, error:** each page has all three. Loading shows the shape of what is coming. Errors say what happened, what
  it affects and what to do, and never blame the user.
- **Counters and results:** a number is followed by its unit and, when it could be misread, its definition.
- **Folding detail away:** put rarely used controls in a native `<details>` ("Operator tools"). Make selectors for it specific
  in tests when `<details>` are nested.

## Never

- Remove the focus outline without replacing it.
- Rely on hover for anything essential, especially on touch.
- Use colour as the only meaning.
- Autoplay sound or motion that cannot be stopped.
- Trap focus without a visible way out.
- Put a primary action and a destructive action side by side with equal weight.
