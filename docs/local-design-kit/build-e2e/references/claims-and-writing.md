# Claims and writing

## Claims

- A claim has three parts: **what**, **how it was measured**, and **what it does not cover**. Put the third part next to the
  claim, not in a footnote.
- Pull every number, hash, address, version and count from its source with a script. Retyping is where errors enter.
- Words to avoid unless proven: *safe, secure, audited, instant, real-time, unstoppable, guaranteed, production-ready,
  enterprise-grade, seamless, best, first*. Prefer the measured version ("about two seconds, measured as...").
- State the limits where the claim is made: testnet or sandbox only, own demo data, one operator, trusts a third party,
  not independently reviewed, known gaps.
- If you overstated something earlier, fix it everywhere, tell the owner in one sentence, and say where it appeared.
- When a requirement and the truth conflict (a form wants "full loop latency" and you measured part of the loop), answer with
  the truth and the definition.

## Writing that people can follow

- **Lead with the answer.** The first line of a section says what the reader will get or do.
- **Plain, concrete words.** Name the thing ("the payer", "the vault"), not the mechanism or the codename. Use the reader's
  words; keep internal terms on developer pages.
- **One idea per sentence, one term per concept.** Do not use "payee" and "recipient" for the same person, or "user" and
  "customer" for the same role.
- **Who does what.** For any flow with several actors, say at each step who acts and whether it is automatic.
- **Numbers carry units and sources.** "2 s", not "fast".
- **Short and complete.** If one sentence answers the question, give one sentence. Add detail only when the reader needs it.
- Avoid filler, announcements of counts, stacked hedges, negative-parallelism ("not X, but Y"), and chains of em-dashes.

## The README, in the order a reviewer needs it

1. One line: what it is. Then the key facts: status, where to run or see it, the video or demo, how to install.
2. **Verify it in five minutes:** the real commands, with timings and what success looks like
   ([`../templates/readme-verify-block.md`](../templates/readme-verify-block.md)). No keys or accounts where avoidable.
3. The problem, in a paragraph.
4. How it works: a diagram (Mermaid renders on GitHub) and a short table of the parts.
5. One full worked example with links to the evidence.
6. What exists (addresses, endpoints, packages) in a table.
7. What has been run or tested, with counts and where the evidence is.
8. How to use it, then install and run from source.
9. Layout and a documentation index.
10. **What is not shown:** the honest limits.
11. Any known red mark (for example, CI that cannot run) with the reason and the local results.
12. Licence. A licence **file** must exist for an open-source claim; a field in a manifest is not enough.

Keep the old long README as a document under `docs/` instead of deleting information.

## Forms and submissions

- Find every limit first (characters, files, formats). Count characters including line breaks. Aim well under the limit.
- Keep a labelled answers file and give the owner a link pinned to a commit so it copies exactly.
- Leave answers about the owner's own history (experience, how they heard of it) for the owner; do not invent them. If an AI
  agent wrote much of the work, say so.
