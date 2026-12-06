# The check ladder

Run the cheap checks often and the slow ones before you publish. Each rung catches something the one below cannot.

| Rung | Command (example) | Catches |
|---|---|---|
| 1 Types and lint | `tsc --noEmit`, the linter | wrong shapes, dead code |
| 2 Unit and component tests | `vitest run` or the project's runner | logic and rendering errors |
| 3 Build | the production build | things that only break when bundled |
| 4 Token and contrast check | `design-system/scripts/check-tokens.mjs`, `contrast.mjs` | raw colours, undefined tokens, failing text |
| 5 Link crawl | `build-e2e/scripts/link-check.mjs <dir>` | broken internal links and assets |
| 6 Browser smoke | `web-ui-build/scripts/ui-smoke.mjs` | console errors, failed requests, overflow, missing landmarks, axe violations, at two widths and two themes |
| 7 Interaction smoke | a project-specific script that drives the main task | a flow that renders but does not work |
| 8 Look at it | read the screenshots | everything a script cannot see |
| 9 Live check | the same smoke against the live URL | deploy and config differences |

## Writing interaction checks that do not flake

- **Wait for the thing the click depends on:** the text that shows the balance, the list that shows the rows, not a fixed sleep.
- **Specific selectors.** When `<details>` or cards are nested, a text filter can match both the outer and the inner one (a
  "strict mode violation"). Narrow by class or role.
- **Open folded sections before looking inside them.**
- **Use the user's route:** click the button as a user would; avoid reaching into internals.
- **Test the refusal paths** as well as the happy path: the simulated failure that must send nothing, the empty account, the
  wrong input, the offline read.
- **Count what you expect.** "At least one record" is a better assertion than "three records" when the data can change.
- **Keep failures useful:** when a check fails, dump the page text, a screenshot and the visible buttons so the cause is
  visible at once.

## Slow checks

A full theme and accessibility sweep across every page in two themes and two widths can take about nine minutes. Run it as a
managed background job writing to a log, and poll. Run the quick smoke first.

## What to do with findings

Order: (1) cannot use it, (2) misleads, (3) off-system, (4) looks off, (5) neater. Fix in that order. A contrast failure is
fixed with the ink token or a darker surface, never by lowering the threshold. If a failure is transient (a rate-limited
public API), retry with a bound and say so.

## Done means

All rungs you ran are green, the screenshots were read, the live URL was checked, and the report lists any rung you could not run.
