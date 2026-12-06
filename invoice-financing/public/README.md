# Public Sepolia backend phase

This phase groups tenant onboarding, both funding modes, the invoice/proof exchange, and external-agent settlement. It excludes all web and UI work. Preserve the existing live reference run.

## Implemented foundations

- `contracts/TenantAuthority.sol` and `contracts/TenantClose.sol`: pin the exporter’s live ENSv2 namespace and reuse the reference settlement logic. Verified on a [Sepolia fork](../../evidence/public-invoice-tenant-fork.md), not deployed as a public service.
- `provision.cjs`: build unsigned exporter registration and delegate rotation calldata from trusted chain snapshots. Verify transaction fields and effects before advancing. These helpers do not deploy a registry or Bloxchain account, acquire a nonce, price gas, or send writes.
- `funding.cjs`: build exact BYO wrap/transfer calls and persist the sandbox budget in SQLite. Open the database only on the backend; never expose its state transitions as public endpoints. Receipt-shaped inputs are observations from a trusted reconciler, not evidence validated by this module. A fixed treasury and the live reconciler must be in place before opening sandbox funding.
- `treasury.cjs`: checks signed funding and journals the original hash and nonce. A failed or ambiguous close does not release budget. Only the verified canonical WETH spend advances to spent, and reclaim requires the exact transfer and event from a verified immutable recovery deployment. `contracts/SandboxRecovery.sol` allows one fixed-size transfer back to the pinned treasury after quote expiry, by a separate keeper. `funding-readiness.cjs` checks allowance and WETH balance at the close block, plus the funded reservation and advance cap for sandbox. A verified pairing lookup and fixed prefunded treasury are still required.
- `deal.cjs`, `chain.cjs`, and `agent.cjs`: allowlist public quote/proof fields, check their bindings and read the verifier, resolve an exporter-controlled `invoice-financing.agent` pointer and the agent’s ENSIP-26 `agent-endpoint[mcp]` record at one block, and classify governed execution. Discovery does not fetch the advertised endpoint. Build discovery readers with `createSepoliaReader`, which disables CCIP Read. The configured exporter name and settlement address must come from a verified tenant record, not caller input.
- `credential.cjs` issues a fresh synthetic invoice credential and generates a proof locally without the issuer key. `signing.cjs` defines typed quote and acceptance data and verifies canonical signatures. The participant API accepts a proof and owner-signed quote and writes only public fields to the deal store.
- `execution.cjs` uses the official Bloxchain SDK to reconcile the original close hash. It checks the settlement call against the trusted deal and distinguishes internal denial from an exact USDC payout with consumed replay state. It does not build, sign or broadcast the close.
- `wallet-provision.cjs`, `governed-provision.cjs`, and `settlement-plan.cjs` build ENS proxy, official deterministic governed mint, and tenant settlement plans. Wallet previews check the signer, nonce and maximum cost. The quote preview reads the fixed v3 route. There is no automatic recovery across the complete onboarding sequence yet.
- `deal-store.cjs` persists only a verified public proof and quote. `agent-api.cjs`, `agent-http.cjs`, `agent-cli.cjs`, and `agent-mcp.cjs` share the scoped agent tools. The [agent quickstart](docs/agent-quickstart.md) includes a local separate-process rehearsal and CLI/MCP configuration. The transport handlers are not independently hosted.
- `governed-policy.cjs` builds close-only agent policy and an exact lender-owner allowance authorization. `discovery-plan.cjs` builds unsigned exporter pointer and persistent agent records. `close-authorization.cjs`, `close-pipeline.cjs`, and the close journal verify the lender and broadcaster signatures, simulate the inner result and exact payout, and journal the original signed attempt before an authorized send. The loopback `agent-server.cjs` defaults to read-only and has no signer configuration.
- `pairing-workflow.cjs` retains the original reviewed settlement deployment and receipt. `pairing.cjs` rechecks the pinned ENS, official governed account, and deployment before use. `participant-backend.cjs` connects the lookup to deal intake and the close pipeline, which also verifies the close-only policy before signing.
- `sandbox-runtime.cjs` composes the budget, treasury worker, live policy and recovery checks, and original-hash reconciliation. BYO requires the exact allowance and sufficient WETH but not a sandbox service. The launchers do not configure sandbox custody, close signers or broadcast approval.

## Phase exit checks still open

1. Complete self-serve onboarding through exporter registration, governed mint, settlement deployment, and owner policy. The [dedicated app namespace](../../evidence/public-invoice-root-registration.md) and scoped registrar are live; a public tenant has not yet been onboarded. The contract-level journeys for both modes and treasury reclaim passed on the fork.
2. Configure and verify the isolated sandbox treasury and per-reservation recovery deployment and allowance before enabling funding. The private issuance, wallet-signed quote and local proof exchange have been exercised through the loopback APIs with local proof verification, not with a fresh deployed tenant.
3. Connect the agent tools and close worker to a deployed service with scoped signers and verified funding, then rehearse against a resolving public namespace. Run an independent agent from the guide and demonstrate replacement on the same quote and proof.
4. Stage the exact live testnet bundles for approval. Verify a fresh tenant payout in each funding mode before calling the backend phase complete.

Do not start the UI as part of this phase.

## Local exporter onboarding API

No existing ENS name is required. Set `SEPOLIA_RPC_URL` to an HTTPS Sepolia RPC,
`INVOICE_ONBOARDING_DB` to an absolute local SQLite path, `INVOICE_REGISTRAR_ADDRESS`
to the scoped registrar's public address, and `INVOICE_EXPORTER_EXPIRY` to a Unix
timestamp in seconds no later than the namespace expiry. Run
`node invoice-financing/public/onboarding-http.cjs`. The service listens only on
`127.0.0.1:8788` by default.

Use `onboardingData` from `onboarding.cjs` to sign the request locally with the
exporter wallet. Send `POST /onboarding/next` with JSON
`{ "request": { "exporter": "...", "label": "acme", "nonce": "0x...", "deadline": "..." }, "signature": "0x..." }`.
Use a nonzero 32-byte nonce and a deadline no more than 15 minutes in the future.
The deadline and transaction amounts use decimal strings on the wire.

A `wallet_review` result includes `previewId` and the exact unsigned step, whose
`from` names the wallet that must sign it. To check a submitted transaction, send
`POST /onboarding/receipt` with the same signed request (or a renewed request from
the same wallet), `previewId`, and `hash`. A pending or unknown receipt retains
the original hash; check it again with `/onboarding/next` rather than sending
another transaction. By default this service does not sign or send any steps.
For an operator-run rehearsal, the separate scoped `INVOICE_REGISTRAR_KEY`
enables the registrar worker only. It returns `approval_required` with the
exact unsigned envelope and digest until that digest is explicitly authorized.
Set `INVOICE_REGISTRAR_APPROVED_DIGESTS` to the comma-separated approved
digests on restart. Do not set it before approval. The worker checks the
current nonce and exact simulation, then journals before sending. It never
signs exporter wallet steps. This is not an unattended public registrar.

## Loopback participant API

After onboarding, run `node invoice-financing/public/participant-server.cjs`
with the same `SEPOLIA_RPC_URL`, `INVOICE_ONBOARDING_DB`, and
`INVOICE_REGISTRAR_ADDRESS`. Also set `INVOICE_PAIR_DB` and `INVOICE_DEAL_DB`
to absolute SQLite paths and `INVOICE_DEMO_ISSUER_KEY` to a private 32-byte
hex key without `0x`. Keep that key stable for the lifetime of the pairing.
The service defaults to `127.0.0.1:8789`. Do not expose this development
launcher publicly or reuse a wallet signing key as the demo issuer key.

Alternatively, set both `INVOICE_ONBOARDING_WEB=1` and
`INVOICE_ONBOARDING_PARTICIPANT=1` on `onboarding-http.cjs` with the same
configuration. It serves these same POST routes on the browser origin
without a separate process. Neither flag enables sandbox custody.

Set `SEPOLIA_SIM_RPC_URL` to a second HTTPS Sepolia reader if the primary
RPC cannot simulate governed mints at the SDK gas limit. Mint review
checks the second reader's chain and pinned block hash before simulating.

Each JSON POST includes `authorization: {request, signature}` from the
onboarding signature above. Treat it as private until its deadline.

| Path | Other request fields | Result |
| --- | --- | --- |
| `/participant/pair` | `mode: "byo"`, `lenderOwner`, `lenderAgent`, `broadcaster`, `recovery` | Next unsigned wallet review or existing verified pairing |
| `/participant/settlement` | Same fields as `/participant/pair`, plus the original settlement transaction `hash` | Canonical confirmation state; an unavailable hash is not accepted as proof |
| `/participant/appointment` | `agentName` | One unsigned delegate unregister, delegate register or pointer update at a time, or `appointed` |
| `/participant/issue` | `pairingId`, `face` | Private synthetic credential for the authenticated exporter |
| `/participant/quote` | `pairingId`, `terms` | EIP-712 quote and a pinned v3 market preview |
| `/participant/attach` | `pairingId`, `dealId`, `terms`, `lenderSignature`, `proof` | Verified public quote and proof stored for the agent |
| `/participant/close-preview` | `dealId` | Current authority, unused quote/tag and funding readiness at one pinned block |
| `/participant/close-result` | `dealId` | Original journal result, or unavailable when no close journal is configured |
| `/participant/funding` | `dealId` | Unsigned next BYO funding step, or sandbox budget/original-hash state. Does not reserve funds |

The two close views require authorization for the stored exporter and
name. Set `INVOICE_CLOSE_DB` to the agent's absolute close journal path to
reconcile results. Neither route signs or submits a close.

Sandbox remains disabled by default. For a review-only sandbox, set
`INVOICE_SANDBOX_ROLES` to a JSON object with the four fixed role
addresses and configure `INVOICE_SANDBOX_BUDGET_DB`,
`INVOICE_SANDBOX_TREASURY`, `INVOICE_SANDBOX_CAP` (wei) and
`INVOICE_SANDBOX_COOLDOWN` (seconds) to match the operator runtime.
This launcher does not load treasury signing keys, reserve WETH, submit
funding, or run the recovery keeper.

Quote terms are `recipient`, `amountIn`, `advance`, `deadline`, and `nonce`.
Amounts and other wide integers are decimal strings. The lender signs the
exact typed quote locally and supplies the canonical `{v,r,s}` signature.
Use an unguessable deal ID. An outside agent needs only the deal ID and
public context, never the exporter authorization or credential.

Save the issue response to `credential.json` inside a private directory
(set `umask 077`) and save the quote response separately to `quote.json`.
Use the local CLI to produce a printable text review and a public proof:

```sh
node invoice-financing/public/participant-cli.cjs print credential.json review.txt
INVOICE_PROOF_DIR=/absolute/matching/proof node invoice-financing/public/participant-cli.cjs \
  prove credential.json quote.json proof.json
```

The CLI refuses to overwrite either output. Pass only the `proof.json`
contents, signed terms, and lender signature to proof intake. Keep
`review.txt` and `credential.json` private. The printable copy is synthetic,
not proof of delivery, PDF authenticity, or a legal payment obligation.

## Staging the first Sepolia writes

For each release run, prepare an absolute JSON profile with `registrar` and
two isolated fresh `paths` (one `byo`, one `sandbox`; each with `exporter`,
`exporterLabel`, `lenderOwner`, `lenderAgent`, `broadcaster`, `recovery`;
the sandbox lender owner must differ from its exporter). Then:

```sh
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com \
SEPOLIA_SIM_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/initial-bundle.cjs /absolute/profile.json
```

The output stages only the first simulatable group: the two exporter-owned
ENS proxy deployments and the official governed mint per path, with pinned
nonces, calldata digests, per-signer worst-case cost, and any gas shortfall.
Each deploy is re-simulated as a plain call (the separate reader handles
providers that cap heavy executions); a failed simulation blocks staging.
Nothing is signed or sent. Later stages (registrar registration, delegate
rotation, settlement deployment, policy, funding, close) are planned by the
services above once the earlier group is mined and are approved separately.

## Local checks

From the repository root, install the pinned dependencies, compile the
contracts, and generate local proving artifacts. The setup is for tests
only and requires internet access to download the checksum-pinned
phase-two input.

```sh
npm ci --ignore-scripts
FOUNDRY_SRC=invoice-financing FOUNDRY_TEST=invoice-financing/test \
  ./node_modules/.bin/forge build --via-ir --optimize --evm-version cancun
proof_dir="$(mktemp -d)/proof"
sh invoice-financing/build-proof.sh "$proof_dir"
INVOICE_PROOF_DIR="$proof_dir" node --test invoice-financing/public/*.test.cjs \
  invoice-financing/check.test.cjs invoice-financing/proof.test.cjs
```

With the reference Forge artifact built, verify the proof adapter against the
mined reference close without private keys or a broadcast:

```sh
SEPOLIA_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/check-reference-proof.cjs
```

Expected: the original proof is accepted, the changed advance fails its local
binding check, the changed proof is rejected by the deployed verifier, and
the typed signatures match the on-chain digests and expected signers.

With the same artifact, check the historical outer-success/internal-denial
receipt and confirmed payout separately:

```sh
SEPOLIA_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/check-reference-execution.cjs
```

Expected: internal ID 4 is denied, ID 5 paid 1 test USDC, and a mismatched
expected advance returns `unverified`. The SDK must also regenerate the mined
close authorization digest from the preceding block. These checks reuse historical
receipts; they are not fresh public tenant payouts.

`check-reference-policy.cjs` compares the three historical owner-policy operations
with the SDK. `check-close-simulation.cjs` uses a Sepolia RPC with
`eth_simulateV1` (PublicNode was verified) to replay the two historical close
calls without sending. The earlier stale signature must fail internally even
though the outer call succeeds.

To simulate the canonical ENS proxies, official governed mint, and v3 quote
without signing or broadcasting:

```sh
SEPOLIA_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/check-provision-previews.cjs
```

For a split-reader check, set `SEPOLIA_RPC_URL` to PublicNode and
`SEPOLIA_SIM_RPC_URL` to Tenderly. Only the governed mint uses the
secondary reader in this probe.
