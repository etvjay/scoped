# Public Sepolia Invoice Financing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** A new exporter and an independently operated agent can close a fresh synthetic invoice on Sepolia in either funding mode, and replacing the agent does not invalidate the quote or proof.

**Architecture:** Keep the reference deployment unchanged. Add an isolated, exporter-controlled ENS namespace and a settlement contract and governed account per exporter/lender pairing. Put a single deal API behind the CLI, MCP adapter, and web app; use verified chain data for authorization and the settlement result.

**Tech Stack:** Node 24, viem, Solidity 0.8.28 and Foundry, ENSv2, official Bloxchain contracts and SDK, Uniswap v3, Circom/snarkjs/Groth16. Defer the web stack and visual decisions until the supplied UI skill is available.

**Spec:** `docs/superpowers/specs/2026-12-06-public-invoice-financing-design.md`.

## Global Constraints

- Sepolia only, chain ID `11155111`. Synthetic invoices and test assets. No PDF authentication, real credit, or cross-contract duplicate-financing claim.
- Keep `InvoiceClose.sol`, the existing demo receipts and keys, and the older sponsor CLI unchanged. Never use the reference deployment for new users.
- Users supply gas in both modes; bring-your-own never relies on the sandbox treasury. Sandbox limits are 1 test USDC advance and 0.0001 test WETH input per run, with no automated replenishment.
- Keep document, face value, credential signature and proving witness out of agent payloads and logs. The demo issuer sees the fields it attests to.
- Keep participant keys local. Approval of this plan does not authorize deploys, spends, publication or submission. Exact Sepolia writes need a separate batch approval.
- All commands below run from the workspace root. Each new focused test runs red before the implementation and green after it. Record the actual output in the evidence ledger or an attached sanitized artifact; no claim based solely on a preview.

## Review Focus

- A valid discovery endpoint resolves to a different key from the current owner: stop before issuing a call.
- Unregister succeeds but replacement does not: report an empty delegate and recover without repeating the mined unregister.
- A sandbox funding RPC times out after reaching the network: hold the reservation and reconcile instead of funding twice.
- A second onboarding request races the first: recover the existing tenant or stop without provisioning a second funded pairing.
- An outer Bloxchain success contains an internal failure: the UI and agent must report a denial, not settlement.

## Phase 1: Provisioning and funding

### Task 1: Live ENSv2 tenant authority and settlement isolation

**Files:** `invoice-financing/public/contracts/TenantAuthority.sol`, `TenantClose.sol`, `invoice-financing/test/PublicTenantClose.t.sol`.

**Interfaces:** `TenantAuthority.currentDelegate() returns (address)` follows the pinned live path from canonical `.eth` through app and exporter registries to `receivables`; missing owners and conflicting bindings return zero. `TenantClose` exposes `business()`, `currentDelegate()`, `quoteDigest(Terms)`, `acceptanceDigest(bytes32,uint256)`, `close(Terms,Signature,Signature,Proof)`, `financed(uint256)`, and `usedQuote(uint256)` with existing quote and proof shapes. Business binding includes chain and namespace path, and EIP-712 domain binds the exact settlement instance.

- [ ] Write fork tests for two different exporter/lender pairings, wrong parent binding, expiry, stale acceptance, replacement on identical terms and proof, and cross-instance signature rejection.
- [ ] Run `FOUNDRY_SRC=invoice-financing FOUNDRY_TEST=invoice-financing/test ./node_modules/.bin/forge test --via-ir --optimize --match-contract PublicTenantCloseTest --fork-url "$SEPOLIA_RPC_URL" -vv`. Expected red: missing new authority/contract entry points.
- [ ] Implement the new tenant path while retaining the reference `InvoiceClose` untouched. Reuse the existing signing, verifier and payout behavior without accepting user-supplied swap calldata. Exercise the actual ENSv2 proxy path and supported resolver on the fork; do not substitute a text record for authority.
- [ ] Rerun the command. Expected green: all named cases pass, and the invalid tenant, stale signer and expired namespace make no payout or replay-state changes.

### Task 2: Owner-reviewed provisioning and recovery

**Files:** `invoice-financing/public/provision.cjs`, `provision.test.cjs`.

**Interfaces:** `planProvision({chainId,exporter,exporterLabel,lenderOwner,mode,lenderAgent,broadcaster})` returns an ordered `WritePlan[]`; each entry includes network, signer, target, calldata, value, nonce, maximum cost and verification conditions. `reconcileProvision({pairingId,receipts})` returns existing or next pending stage. A pairing ID binds network, exporter and lender.

- [ ] Add tests for concurrent onboarding, wrong signer/network, registrar losing authority, an unauthenticated namespace change, ambiguous receipt, and interruption after delegate unregister.
- [ ] Run `node --test invoice-financing/public/provision.test.cjs`; expect red for the missing entry points.
- [ ] Wire canonical factory, resolver and UserRegistry provisioning, then the Bloxchain governed account and contract. Verify current package versions and official addresses; use the SDK in the execution path. Reject platform ownership or role settings that would let the namespace service change a user's `receivables` owner. Use wallet previews for user writes.
- [ ] Rerun the tests and rehearse the ordered plan against the Sepolia simulator. Expected: idempotent recovery, real standard ENS resolution, and live registry ownership reads agree for both exporter and agent names. Verify a funded path never proceeds on unresolved prior submissions.

### Task 3: Funding adapters and sandbox cap

**Files:** `invoice-financing/public/funding.cjs`, `funding.test.cjs`; persistent reservation schema and migration alongside the adapter.

**Interfaces:** `planOwnFunding({pairing,amount}) -> WritePlan[]`. `reserveSandbox({pairingId,exporter,requestId,amount,expiresAt}) -> Reservation`. `reconcileFunding({reservationId,txHash}) -> Reservation`. States: `reserved`, `funding_unknown`, `funded`, `spent`, `expired_unfunded`, `reclaimed`. Only expired unfunded and verified reclaimed reservations return capacity.

- [ ] Add tests for exact WETH funding, allowance scope, concurrent reservations, idempotent retries, cap exhaustion, stale reservations, failed reclaim and owner-only recovery. Include a bring-your-own run with sandbox services disabled.
- [ ] Run `node --test invoice-financing/public/funding.test.cjs`; expect red.
- [ ] Implement a funded-boundary cap backed by a fixed isolated treasury, with transactional uniqueness for wallet and request, a cooldown and no automatic replenishment. Sandbox test owner can recover unused WETH only to its treasury. BYO uses user-approved wallet writes to a configured account, independently of the sandbox.
- [ ] Rerun tests and sequential simulations. Expected: committed plus spent WETH never exceeds budget; uncertain writes hold capacity; spent WETH does not return when a close returns USDC surplus.

## Phase 2: Deal and agent workflow

### Task 4: Invoice, quote and proof

**Files:** `invoice-financing/public/deal.cjs`, `deal.test.cjs`, local prover adapter, printable invoice template.

**Interfaces:** `createInvoice` returns an exporter-only credential and `dealId`; `quoteDeal` returns canonical terms, owner signature, chain, settlement and expiry; `attachProof({dealId,proof})` validates the public inputs against that quote and records no witness. `getAgentContext(dealId)` returns only the public terms, role context, proof and outcome.

- [ ] Add tests for issuer mismatch, 80% boundary, changed advance, expired quote, synthetic document/proof separation and no private fields crossing the agent response boundary.
- [ ] Run `node --test invoice-financing/public/deal.test.cjs`; expect red. Implement using the existing circuit and a pinned matching proving key. Separate witness generation from agent/API payload formatting. Rerun tests and check the proof against the deployed verifier with a read-only call.

### Task 5: External agent integration and close run

**Files:** `invoice-financing/public/discovery.cjs`, `api.cjs`, `agent-cli.cjs`, `agent-mcp.cjs`, `agent.test.cjs`, `invoice-financing/public/docs/agent-quickstart.md`.

**Interfaces:** Shared typed tools `resolve_deal`, `get_quote_and_proof`, `preview_close`, `submit_acceptance`, `get_execution_result`. Discovery resolves exporter name and agent pointer, checks the current delegate and recognizes `authority_changed`. `submit_acceptance` takes only the exact deal ID, reviewed quote digest and exporter signature; lender signer and broadcaster are separate. Outcome distinguishes `submitted`, `confirmed`, `denied` and `unverified`.

- [ ] Add tests for mismatched agent name/address, absent or unsafe endpoint, revoked signer, expired acceptance, receipt recovery and internal Bloxchain denial. Run `node --test invoice-financing/public/agent.test.cjs`; expect red.
- [ ] Implement discovery with the ENSv2 resolver and published ENSIP-26 endpoint records. The API does not fetch arbitrary agent URLs or forward credentials. Route build/authorization through the current Bloxchain SDK with a close-only role, preserve returned IDs, and reconcile on an ambiguous outcome instead of retrying.
- [ ] Rerun tests. Run an external agent with only the quickstart, deal ID, wallet profile and scoped signer in an isolated rehearsal. Expected: authenticated preview followed by settlement; after rotation, old agent stops and independent Agent B uses the same quote and proof. Save tool-call summaries and receipt evidence without sensitive payloads.

## Phase 3: Web surfaces and public verification

### Task 6: Landing page, sandbox and docs

**Files:** `invoice-financing/public/web/` and `invoice-financing/public/docs/`. Final file structure, UI stack and browser test command are set after reading the supplied UI skill.

- [ ] Integrate landing, wallet/network and funding choice, invoice creation/print, local proving, named agent appointment, close preview and outcome timeline using the Phase 2 API. Keep the verified reference run viewable without a wallet.
- [ ] Add browser journeys for both funding modes, switching after sandbox exhaustion, incorrect network, interrupted onboarding, stale agent and payout versus internal denial. Open the running app and use the feature, not only its test suite.
- [ ] Ship a wallet quickstart, agent configuration example, role and privacy docs, evidence links and sponsor feedback drafts. No publish or submission yet.

### Task 7: Acceptance and handoff

- [ ] Run `node --test invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs invoice-financing/proof.test.cjs` with `INVOICE_PROOF_DIR` set, the focused Forge suite and the browser journeys. `python3 scripts/check_evidence.py` must pass; verify chain claims separately.
- [ ] Rehearse both exact live transaction sequences against current Sepolia state, including gas that the simulator reports for inner Bloxchain calls. Present one exact approval bundle per release run with signers, calldata digest, nonces and maximum spend.
- [ ] Once authorized, run both paths from fresh tenant wallets. Verify standard ENS name resolution, current authority, Bloxchain internal result, v3 swap, payout and tag at receipt blocks. Record independently observed effects and document any skipped checks.
- [ ] Prepare the hosted live link, 2–4 minute walkthrough and both sponsor feedback artifacts. Publishing, form submission and contest entry are separate outward writes and require authorization.
