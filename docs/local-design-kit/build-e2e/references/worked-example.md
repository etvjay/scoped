# A worked example

One real build, as evidence that the rules earn their place. The project was a testnet system of smart contracts, an SDK, an
API, a web app, docs and a demo video, built and released with an AI agent in about a week and submitted to a hackathon.
Nothing here is specific to that stack; look at what happened, not the technology.

| Rule | What happened | What it taught |
|---|---|---|
| 1 Agree before you build | A demo video was built without agreeing the storyboard, voice or reference. The owner asked, "did we discuss the composition, storyboarding and direction before you went ahead?" The honest answer was no. | Work stopped, the gaps were listed (no reference, no storyboard approval, the tool the owner named was not used), a storyboard was proposed as plain text, approved, and only then rendered. |
| 2 Define done | The hackathon's judging criteria and submission requirements were turned into a checklist: public repo, addresses, a few full-loop transaction hashes, a video under three minutes. | Every later check pointed at an item on that list. A required item (a LICENSE file) was found missing only because the list asked for "open source". |
| 3 Verify against reality | 23 transaction links and 19 contract addresses in the submission were each read back from the chains. Two table rows had no reactive-chain transaction; they were found in the chain's logs and added. A live run was verified by re-reading every hop from chain state. | "It deployed" would have shipped two gaps. Reading the real system found them. |
| 4 Tests that can fail | A new contract passed 16 tests on the first run. Breaking the code four ways showed 12, 1 and 1 tests fail, and one mutant survive; the survivor was a guard that cannot fire in that context and was documented as a duplicate. | A green run on first try was not trusted until the tests were shown able to fail. |
| 5 Protect what shipped | After submitting, the new version was built on a branch, deployed as a separate preview project, and the submitted commit was tagged. The live site moved only when the owner said "merge, publish, deploy". | The owner could see v2 without risking the entry; rollback was one tag away. |
| 6 Honest claims | A document said a latency was "measured across the full loop". It was origin block to callback block. The statement was corrected in the docs, the form answers and the video script, and the definition was written next to every number. | Reviewers check numbers against the transactions; a precise, narrower claim survives that check. |
| 7 Secrets | The owner pasted package-registry and hosting tokens into the chat. Each was used through the environment for one command, a temporary credentials file was deleted, and the owner was told repeatedly to revoke them. A scan of the whole tree found none stored. | Tokens in chat are exposed; treat them as short-lived and say so. |
| 8 Hand over | The owner could not find a file in the file panel. The fix was to host it and give a link pinned to a commit, then compare the downloaded file's checksum with the original. A form limited answers to 960 characters; the answers were cut to well under, with the character counts printed. | "It is in the folder" is not a handoff. A verified link is. |

## What cost the most time (and is now in `env-traps.md`)

- A changed `HOME` variable silently broke git credentials, so pushes failed while everything else worked.
- A background job started with a plain `&` died as soon as the tool call returned.
- A repackaged tarball came out empty because the package's pre-pack script deleted its build directory.
- A new package version took about five minutes to appear on the registry; a cached "not found" made it look worse.
- A raw-file host served a stale file for several minutes; links pinned to a commit fixed that class of problem.
- A public API limited a log query to 200 blocks; scanning in chunks fixed it.

## What worked in the conversation

- When asked "which is best?", give one recommendation and the reason. If it is close, say what decides it.
- Show what was verified and what was not, with numbers.
- Give a link that opens, checked by downloading it.
- When you change your mind, say what new fact or re-weighting caused it, and do not pretend it was always the plan.
