# Verify and record evidence

## The standard

For each success check in the brief: **run the real thing, read the result from the real place, compare it to the check.**
"It built" and "the command exited 0" are only evidence that the command ran.

## Where to read from

| You claim | Read it from |
|---|---|
| It is deployed | The live URL, in a real browser (page text, console errors), not the deploy tool's "Ready" |
| It is published | The registry's own API, then install it into an empty directory and run it |
| It is merged | The default branch's current commit and the file at that path |
| A transaction or job happened | The system's own records (receipt, log, row), by id |
| A number | The source of the number, recomputed with a script |
| A link works | A request to the link, comparing the bytes you expect |
| A file is the one you made | A checksum against the original |
| Tests pass | The count and the failures from a fresh run, not a remembered one |

## Make verification repeatable

- Record each check as a **command with its expected output**. Run it, time it, and keep the timing ("about 10 seconds").
- Commands you put in a README must be commands you ran. If you cannot run one, say so beside it.
- Keep a **ledger** (a JSONL or Markdown table) of runs: what, when, ids, links, result.
- Use a **clean start** for installs and builds: an empty cache or directory, a fresh clone. Things that work only on your
  machine are not verified.
- For anything with a UI, use a **real browser**: check the text, the console, the network failures, a screenshot at desktop
  and phone width, and an accessibility pass.

## Reading numbers honestly

Define the measurement beside the number: what starts the clock, what stops it, the resolution, what it excludes, the sample
size. Example: "1 to 2 s from origin block to callback block, from block timestamps, 1 s resolution; it leaves out the time
to include the origin transaction." If you changed the definition, change every place the number appears.

## When a check fails or is flaky

1. Reproduce it once, on purpose, with the smallest case.
2. Read the actual error and the state around it.
3. Decide: wrong test, wrong code, wrong environment, or a transient dependency (rate limit, cache, propagation delay).
4. For a transient cause, retry with a bound and report that it was transient and how many tries it took.
5. Never mark something verified that you could not make pass.

## A check you cannot run

Say what you could not run and why, give the owner the exact command, and do not describe it as done. Typical reasons: no
credentials, a paid service, an account only the owner holds, a device you do not have.

## Before you say "done"

Re-read the owner's original request. List its concrete success criteria (exact outputs, values, paths, formats). For each,
point to the evidence. If any criterion is unverified, say so in the first lines of your report.
