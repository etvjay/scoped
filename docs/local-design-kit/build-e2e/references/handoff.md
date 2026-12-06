# Hand over

The owner cannot see your terminal and may not find your files. Make the result **easy to open and easy to trust.**

## What the report contains (in this order)

1. **Outcome** in one or two sentences, with the links that prove it.
2. **What you checked** and how, with numbers. Then **what you did not check** and why.
3. **What changed** (branches, tags, versions, deployments) and what was deliberately left unchanged.
4. **What only the owner can do,** as a short numbered list (log in here, paste this, revoke these, decide that).
5. **What is next,** with your recommendation and the cost.

Use [`../templates/handoff-report.md`](../templates/handoff-report.md).

## Make artifacts findable

- If the owner works in a browser and cannot browse your files: give a **link** (pinned to a commit so it cannot be stale),
  tell them the exact menu path if the platform offers a file panel, or paste the content in the reply.
- Verify every link you give by downloading it and comparing a checksum or a diff.
- Large text the owner will paste somewhere (forms, descriptions) goes in a file with a link **and** in the reply, in a code
  block that copies cleanly.
- Say how many characters, pages or minutes it is when a limit applies.

## Tell the truth about state

Name anything unfinished, any workaround, any check that was transient, and any decision you made on the owner's behalf.
If you used an owner-provided credential, say what you did with it, that it is deleted, and that they should revoke it.

## After the handoff

Update the skill, the runbook or the decision log with what you learned: the trap, the command that finally worked, the
check that caught the bug. The next build starts from that.
