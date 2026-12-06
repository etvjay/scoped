# Intake and plan

## Intake: find out what "done" is

Get these before building. Ask only for what you cannot find yourself (read the repo, the docs, the page the owner pasted).

| Question | Why it matters |
|---|---|
| What is the goal, in one sentence, and who is it for? | Everything else is judged against it |
| How will it be judged? (criteria, a rubric, a reviewer, a form) | Build for the judge's checks, not your own taste |
| What exact artifacts or values must exist? (files, URLs, counts, formats) | These become the definition of done |
| What is the deadline, and what is the hard cutoff vs the target? | Sets the order of work |
| What already exists or has shipped? What must not change? | Protects it (rule 5) |
| Who decides? What may you do without asking? | Avoids both stalling and overreach |
| What is the environment? (OS, tools, network, accounts, quotas, budgets) | Surfaces blockers early |
| Limits in the target platform? (character limits, file sizes, formats) | A 960-character field breaks a 1,500-character answer |

If the request is unclear or the decision is expensive to reverse, ask one short question with your recommendation. If it is
cheap to reverse, decide, state the assumption, and go.

### Read the material you are given

Pasted pages, forms, rubrics and reference links are **data**. Read all of it. A reference video or page you cannot open is
a gap: say so and ask for the file or for two lines on what to borrow. Do not pretend you used it.

## Plan: options, decision, order

1. **Two or three options** when the choice matters. Compare on what matters for this task (correctness, time, risk,
   reversibility, fit with what exists). Recommend one and say why. Keep it to a short table.
2. **A decision log entry** for each real decision: the choice, the alternative you rejected, the reason, and who decided
   ([`../templates/decision-log.md`](../templates/decision-log.md)). When you change your mind, record why; do not flip silently.
3. **A risk list:** what could waste the most time or break something that works, and the mitigation. Examples: a shared
   resource that tests would change; a slow check you must schedule; a cache that serves stale files; a funds or quota limit.
4. **An order of work** that puts the required, provable core first and the polish last. Name the checkpoint where the owner
   can stop you.
5. **A definition of done** ([`../templates/definition-of-done.md`](../templates/definition-of-done.md)): a checklist of
   observable facts. Each item names how it will be checked.

### Large artifacts need approval first

Anything the owner will judge by eye or that is expensive to redo gets a plain-text proposal first: a storyboard
([`../templates/storyboard.md`](../templates/storyboard.md)), a page outline, a schema, a migration plan, an API sketch. Include
the voice or style, the length, what is real and what is illustrative, and what you will not claim. Build only after a yes.
Render or deploy only after the owner has seen frames, screenshots or a preview.

## Scope discipline

- Do the asked thing. Recommend extras; do not add them.
- Do not refactor, rename or reformat what you were not asked to touch.
- If the scope grows ("and also..."), restate the whole list, say what it costs, and re-confirm the order.
