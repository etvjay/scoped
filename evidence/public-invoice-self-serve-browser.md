# Public invoice self-serve browser, local verification

Verified December 6, 2026 UTC, on `scoped/self-serve-release` with Node
24.19.0, Chromium headless shell 158, and Forge 1.7.1. This is local fixture
and fork evidence. No key material, credential, witness, signature, or
wallet transaction was sent to a live network by these checks.

## Browser

From the release worktree:

```sh
CHROMIUM_BIN=/absolute/path/to/chromium node invoice-financing/public/web/test-browser.cjs
```

Expected and observed: a wrong-network wallet cannot progress; switching
to Sepolia unlocks the form. Explicit proxy and settlement sends reach
the injected fixture wallet, preserve the original pending hash across a
reload, and do not send again. The settlement transaction is a zero-value
creation. Sandbox capacity and BYO funding are checked for distinct deals.
A synthetic invoice prints separately from its issuer signature and the
private credential is downloaded only on explicit request. Quote export
excludes the credential. The page rejects a witness-bearing upload
before POSTing, and attaches the fixture public proof and lender signature.
Appointment recheck clears a stale view. The page distinguishes stale
authority, denied close, and payout and recovers the outcome by deal ID
after reload. The transport uses real loopback HTTP; chain states, the
wallet, and receipt transitions are fixtures.

## Backend, proof and contracts

```sh
INVOICE_PROOF_DIR=/absolute/matching/proof node --test \
  invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs invoice-financing/proof.test.cjs
npm test
python3 scripts/check_evidence.py
```

The invoice regression passed 112 tests with zero failures; the packaged
remote endpoint test was skipped. The default npm test passed, and the
evidence ledger recorded 72 checks and 19 deployments. The participant
integration suite runs the local prover, not a network
prover. The JS funding tests also reopen the real budget store and check
that an existing unverified intent consumes capacity and keeps its
original hash. Evidence validation checks structure, not chain state.

The [pinned Sepolia fork command](public-invoice-tenant-fork.md) at block
12281608 passed 11 of 11 tests. An initial invocation without the fork
reported failures because those suites exercise Sepolia contracts and
require its chain ID. The local fork is not evidence of a fresh hosted or
live rehearsal.
