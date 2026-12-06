# Evidence ledger

Create an entry in `ledger.json` for each process used to support a claim. Keep output artifacts under `evidence/` after removing secrets and private data. Prefer output from a fresh run on the revision being reported. Large artifacts may live at stable links instead.

Each `checks` item names a unique `id`, the `claim`, exact `procedure`, `revision` (commit or explicitly identified worktree), `checked_at` as ISO 8601 UTC, `expected` and `observed`. `status` is `passed`, `failed`, `blocked`, `skipped`, or `simulated`. Passed and simulated checks need an `artifact` (workspace-relative path or HTTPS link). Note tool versions in the artifact or procedure. Record the expected error for denial tests.

Each successful entry under `deployments` needs an `id`, `network`, `chain_id` (or `"not applicable"` if the network has no EVM ID), `address`, `transaction_id`, `block` (height or hash), `proof` (public explorer transaction URL or sanitized receipt artifact), and `check_id` pointing to a passed check that records how the receipt and resulting state were independently verified. Use concrete network-native identifiers. Record nondeployment writes in the check's observed result and artifact, including transaction IDs and relevant addresses. Keep simulations, failed deploys, and pending broadcasts in `checks` only.

`python3 scripts/check_evidence.py` checks ledger structure and local artifact existence. It cannot validate that a transaction occurred, a URL is live, or that a status is truthful. Review the receipts and target network before claiming deployment.
