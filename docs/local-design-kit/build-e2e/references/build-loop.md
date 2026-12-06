# The build loop

Small steps, each one verified, committed and reversible.

## One iteration

1. **Read before you write.** Open the file, the config, the existing tests, the neighbouring code. Match conventions. Where
   the project is silent, use the idiomatic practice of the stack.
2. **Make the smallest change that moves a check from red to green.** Write or update the test first when behaviour changes.
3. **Run the fast check** (unit tests, type check, build). Fix the cause, not the symptom. After two failed fixes, stop and
   find the root cause (read the error and the code around it; reproduce in isolation).
4. **Commit** with a message that says what and why. Push to a branch often so nothing exists only on your machine.
5. **Look at it.** For anything visual, take a screenshot and read it. For anything you ran, read the output. A passing
   check does not show how it looks.

## Tests that can fail

- Green is not proof. After the tests pass, **break the code on purpose** (remove the call, drop a condition, widen a bound)
  and confirm tests fail. Restore the code and confirm green again.
- A mutant that survives means a weak test or dead code. Decide which, say so, and either strengthen the test or document the
  guard as defensive.
- Cover the hostile and boundary cases explicitly: empty, huge, duplicate, wrong sender, wrong order, partial failure, retry,
  slow dependency, low resource.
- Measure what you rely on (time, memory, gas, bytes) in a test with an assertion, so a budget cannot be exceeded silently.
- If you fix a flaky test, find why it flaked. A wait for the thing the test actually depends on is better than a longer sleep.

## Changing what already exists

- **Add; do not rewrite,** when something deployed or shipped depends on it. A new module beside the old one keeps the old
  tests and the old behaviour valid.
- **Pinned surfaces** (an exact list of public functions, a schema, a snapshot) exist so changes are reviewed. When one
  fails after an intended change, review the diff, then update the pin on purpose.
- **Keep one source of truth.** Generate derived files (types, clients, ABIs, OpenAPI) from the source and check them in CI.

## Branches, commits, pull requests

- Work on a branch from the default branch. Never commit straight to it unless the owner says.
- Open a pull request with a body that lists what changed, how it was checked, and what was not changed. Merge only when the
  owner has asked for it or has delegated merging.
- No force-push, no history rewrite, no `reset --hard`, no deleting branches or tags you did not create, unless asked.
- If the platform's CLI for pull requests fails, use its REST API directly.

## Commands that wait

Anything over about a minute (full test suites, renders, deploy waits, browser checks) runs as a managed background job that
writes a log, and you poll the log. Do not rely on a plain `&` inside a tool call; it can die when the call returns.

## Triage

When several things are wrong, order them: (1) breaks the goal, (2) breaks what shipped, (3) misleads the reader,
(4) looks bad, (5) could be neater. Fix in that order and say what you left.
