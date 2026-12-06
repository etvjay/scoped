# Task flows and the patterns that make them trustworthy

## Shape of a flow

**Entry -> decide -> review -> act -> result -> what is next.** Show where the user is, what each step needs from them, who
acts at each step, and what happens if they stop.

## Pre-filled fields are visible

If a field falls back to the signed-in user (or any default) when left empty, show it. A "Who is who" box lists each role and
who fills it, and how many confirmations the user will have to give. Nothing is filled in silently.

## Review, then act

For anything that costs something or cannot be undone:

1. Build the action from the form and show it **in plain words** (what will happen, to whom, how much, by when).
2. **Validate or simulate** it against the real system before asking the user to confirm. If it would fail, say why and do not ask.
3. Freeze the reviewed action. If the inputs change afterwards, mark the review stale and disable the confirm until it is redone.
4. **Build the review from fresh data.** Wait for balances, rates or permissions to load first; otherwise the review is
   built on stale numbers and the confirm is disabled for a reason the user cannot see.
5. Confirm. Show progress step by step. After each step, re-read the real state before moving on.
6. End on the result, with the link or id that proves it.

## Show who acts

Every step of a process is badged: who does it, and whether it is automatic. In a demo where one person plays every role,
say so. The automatic step is the one that carries the product's promise; make it visible.

## States

Every page and component has loading, empty, error and success. Loading reflects the shape of the content. Errors say what
happened and what to do. A read that failed says "could not read", never "OK".

## Live data

- Poll gently, show "updated at", and offer Refresh. Never present a failed read as a healthy one.
- Stop polling when the state is final.
- Announce changes with `aria-live="polite"`.

## Guided first run

Offer a short checklist for a first-time user. Each step turns done when the real state shows it (a balance, a transaction,
a record), not when the user clicks "done".

## Tools for builders on the same page

Commands must work as written. Prefer the shortest correct form (`npm i pkg`, `npx -y pkg`). Test them from an empty
directory before you publish them on a page.
