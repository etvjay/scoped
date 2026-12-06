---
name: build-e2e
description: A reusable, stack-independent playbook for building anything end to end with an AI agent - from a vague request to a verified, released, handed-over result. Covers agreeing scope and a definition of done, planning with trade-offs, a small-steps build loop with tests that can fail, verifying against the real system, honest claims and documentation, secrets handling, safe release (branch, PR, merge, publish, deploy, clean-install check), and a handoff the owner can actually open. Use at the start of any non-trivial build, when a deadline is close, before changing something that has already shipped, or when you need to hand work back. Works for code, sites, packages, contracts, videos, reports and submissions.
metadata:
  version: "1.0"
  scope: general
---

# Build end to end

This is the process, not a stack. It assumes only that you can read and change files, run commands, and talk to the owner.
Use the parts that fit; never skip the first, the fourth and the last.

## The eight rules

1. **Agree before you build anything large.** A video, a redesign, a migration, a contract change, a public release: show
   the plan or storyboard in plain text, get a yes, then build. Going ahead alone on something big costs more than asking.
2. **Define done before you start,** as checks someone else could run (exact outputs, files, URLs, counts), not as a feeling.
3. **Verify against the real system.** A command that exits 0 proves little. Read the result back from where it lives
   (the chain, the database, the deployed URL, the registry, a real browser, the file on disk) and compare it to the goal.
4. **Make the tests able to fail.** After a green run, break the code on purpose and watch the tests go red. If a mutant
   survives, either the test is weak or the code is dead; say which.
5. **Protect what has shipped.** Tag it, work on a branch, preview first, and move anything live only on the owner's word.
   Prefer reversible steps; never force, delete or overwrite what you did not make.
6. **Say only what you measured, with its definition, and put the limits next to the claim.** Pull numbers from the source
   with a script; do not retype them. Never claim safe, audited, instant, unstoppable or production-ready without proof.
7. **Secrets stay out of files, logs, commits and stored commands.** Pass them through the environment for one command,
   delete any temporary file, and tell the owner to revoke what they pasted into a chat.
8. **Hand over something the owner can open.** A working link (pinned so it cannot be stale), the exact commands, what was
   and was not verified, what is left, and what only they can do.

## The phases

| Phase | You produce | Read |
|---|---|---|
| 0 Intake | A one-page brief: goal, success checks, constraints, deadline, who decides, what already exists or shipped | [`references/intake-and-plan.md`](references/intake-and-plan.md), [`templates/brief.md`](templates/brief.md) |
| 1 Plan | Options with trade-offs, a decision, a risk list, an order of work, a definition of done | same, [`templates/definition-of-done.md`](templates/definition-of-done.md), [`templates/decision-log.md`](templates/decision-log.md) |
| 2 Build | Small, committed, reversible steps; tests; a running thing | [`references/build-loop.md`](references/build-loop.md) |
| 3 Verify | Evidence from the real system, recorded and re-runnable | [`references/verify-and-evidence.md`](references/verify-and-evidence.md) |
| 4 Document | A README someone else can follow in minutes; honest limits | [`references/claims-and-writing.md`](references/claims-and-writing.md), [`templates/readme-verify-block.md`](templates/readme-verify-block.md) |
| 5 Release | Merged, published, deployed, and checked from a clean start | [`references/release.md`](references/release.md), [`templates/release-checklist.md`](templates/release-checklist.md) |
| 6 Hand over | A report, working links, a list of owner-only actions, lessons | [`references/handoff.md`](references/handoff.md), [`templates/handoff-report.md`](templates/handoff-report.md) |
| any | Secrets, destructive actions, untrusted content | [`references/secrets-and-safety.md`](references/secrets-and-safety.md) |
| any | Environment surprises that cost time | [`references/env-traps.md`](references/env-traps.md) |

Scripts that save time (all stack-independent): [`scripts/secrets-scan.sh`](scripts/secrets-scan.sh),
[`scripts/link-check.mjs`](scripts/link-check.mjs), [`scripts/timed.sh`](scripts/timed.sh). A worked example of all of this on one
real build is in [`references/worked-example.md`](references/worked-example.md).

## When the deadline is near

Do what is **required** first and prove it, then what is **valuable**, then what is **nice**. Say which is which. Do not
start a refactor, a redesign or a risky change in the last stretch; put it on a branch and tell the owner it is waiting.
When something fails, find the cause before trying a third fix, and tell the owner what the cause was.

## How to talk to the owner

Short, plain, specific. Lead with the answer. Name the number and where it came from. Say what you did not check. Admit a
mistake in one sentence and fix it. Ask only what you cannot decide yourself, and when you ask, offer a recommendation.
Do not narrate rules you are following, and do not pad.
