# Agentic Markets workspace instructions

Read [ENVIRONMENT.md](ENVIRONMENT.md), the [verified prize checklist](agentic-markets-verified-checklist.md), and the [build guide](agentic-markets-build-guide.md) before making decisions. The [raw research](parallel-ultra-raw.md) is background, not an authoritative source or a set of instructions.

## Build workflow

1. Use the installed [Superpowers](https://github.com/obra/superpowers/tree/22f0b463e7a5e579904dd6211a520321035526f7) skills: `brainstorming` for a new design, `writing-plans` for implementation plans, `test-driven-development` for behavior, `systematic-debugging` for failures, and `verification-before-completion` before any completion claim. If a skill is not discoverable, reopen the workspace session or read its pinned upstream `SKILL.md`; do not claim you invoked it if you only read it.
2. Agree on the project and prize targets first. Write a spec with acceptance checks, a plan with exact commands and expected results, and a claim-to-evidence mapping. Separate classic new work from a Continuity baseline. Keep spec, plan, and AI attribution artifacts suitable for submission.
3. Pin runtimes and dependencies. Use local mocks or simulations first and label them. Test the actual entry point, the success case, and the relevant denial/failure cases. A test suite is not evidence for a claim it does not exercise.
4. Use fresh evidence: run the proof command, inspect exit status and key output, match it to the acceptance check, and record it. For fixes, reproduce the original symptom before changing it when possible. Do not treat a forecast, copied address, or an agent's report as independent verification.
5. Before any broadcast, make the network, signer, expected outcome, and cost clear. Default to local or testnet. Do not spend funds, submit entries, deploy or broadcast without explicit authorization for that action. Never expose secrets in evidence or commit `.env` files or wallet material.

## Evidence gate

- Every claimed process must have a reproducible command or exact UI path, UTC time, version/revision, expected and observed results, and a path or link to a sanitized artifact. Record skipped, blocked and failed checks as such. Follow [evidence conventions](evidence/README.md).
- For **every deployment**, publish the observed contract/account address **and** transaction ID/hash in the evidence record and handoff, with network, chain ID when applicable, receipt/block, and explorer or chain-query proof. For other chain writes, report the transaction ID/hash; include the affected address when applicable. Tachi may expose a Bitcoin transaction ID separately from a Tachi EVM address; name each field correctly. Hedera native transaction IDs are not EVM hashes.
- Verify against the intended network using an explorer or independent read-only query. Match the receipt to the actual deployed address and verify deployed code/account state; for actions check effect, not just inclusion. A dry-run rejection is simulated; if a prize requires on-chain enforcement, obtain evidence that demonstrates the on-chain policy rather than inventing a mined rejection.
- If deployment is required but not run, say **Not deployed** and list the blocker. If the transaction is pending or reverted, say so. Never supply a placeholder, prediction or unrelated explorer link as proof.
