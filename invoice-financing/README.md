# Private invoice financing

Preparation scaffold for ENSv2 + ParticleCS/Bloxchain + Uniswap on Sepolia.
The existing CLI and AgentCheckout spike are not changed. `InvoiceClose.sol`
implements atomic settlement; `invoice.circom` and `proof.cjs` implement the
invoice proof. Live governance and checkout are not wired yet.

## Start here

Node 24.19.0, npm 11.16.0, pinned workspace dependencies and Foundry:

```sh
npm ci --ignore-scripts
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com node invoice-financing/check.cjs
node --test invoice-financing/check.test.cjs
```

To inspect a real exporter namespace, append the exporter label without `.eth`.
No signing key is needed. A successful infrastructure check proves only bytecode
availability. It does not prove those contracts are configured for this project.

## Local fork and proof

```sh
FOUNDRY_SRC=invoice-financing FOUNDRY_TEST=invoice-financing/test \
  ./node_modules/.bin/forge test --fork-url https://ethereum-sepolia-rpc.publicnode.com \
  --fork-block-number 12280921 --match-contract ENSAuthorityTest
proof_dir="$(mktemp -d)/proof"
sh invoice-financing/build-proof.sh "$proof_dir"
INVOICE_PROOF_DIR="$proof_dir" node --test invoice-financing/proof.test.cjs
```

The fork test uses a local proxy to exercise the canonical UserRegistry
implementation. It impersonates the registrar only on the fork. The
controller retains an explicit child-level unregister permission across
transfers. The child’s current owner is the signing key. The test does not
provision a live name.

The proof setup is for development only. Its proving key and generated
Solidity verifier must come from the same setup. The close pays exactly the
proven advance and returns any excess swap output to the governed lender.

To run the real payout fork test with a fresh setup, replace the generated
fixture `test/generated/Groth16Verifier.sol` with the verifier exported into
`$proof_dir`, then run from the workspace root:

```sh
INVOICE_PROOF_DIR="$proof_dir" FOUNDRY_SRC=invoice-financing FOUNDRY_TEST=invoice-financing/test \
  ./node_modules/.bin/forge test --via-ir --optimize --ffi --fork-url https://ethereum-sepolia-rpc.publicnode.com \
  --match-contract InvoicePayoutTest -vv
```

This uses real Uniswap and token bytecode on a local Sepolia fork, plus the
generated verifier and canonical ENSv2 code. The exporter namespace and
Bloxchain account are created on the fork only. The test uses signed guard and
role batches, checks internal Bloxchain execution status and revert data hashes,
and verifies that the agent cannot grant itself a WETH allowance. Only enable
Foundry FFI for the trusted local test suite.

## One build pass, in dependency order

1. **ENS authority.** Use the canonical ENSv2 ETHRegistry. Check the current
   exporter owner against an issuer-attested corporate controller. Look up the
   current subregistry, then its `receivables` child owner; that child owner is
   the settlement signer. Bind the expected subregistry to the business
   attestation, and verify the corporate controller retains authority to
   replace the child. Treat transfers, expiry, zero owners and unexpected
   subregistry changes as failures. Validate the deployed registry's behavior
   for expiry and rotation before using these methods as an authority oracle.
   The child is dedicated to finance, not a proof of legal identity.
2. **Invoice proof.** Choose and pin a proof toolchain only after verifying its
   compiler, signature primitive and Solidity verifier locally. Use a synthetic
   issuer to sign the invoice ID, face value, business and asset. Prove that
   the requested advance is at most 80% of the hidden face value in the same
   currency. Bind public signals to the issuer, business, chain, settlement
   contract, deal digest and invoice tag. Derive the tag from a high-entropy,
   stable issuer-scoped invoice identifier, not from a quote, signer or PDF.
   A signature-only fixture is acceptable during development, not for a ZK claim.
3. **Closing contract.** Require a current ENS delegate's typed acceptance and
   an unexpired lender quote. Bind amount, payout asset, recipient, nonce and
   deadline; require the expected governed lender caller. Consume the invoice
   tag before external calls, enforce exact-input and minimum payout with the
   official Uniswap router, and revert the whole transaction on payout failure.
   Pin the router and allowance scope. No generic calldata from an agent.
4. **Governed account and CLI.** Configure the Bloxchain role so it can call
   only the closing function, not directly move funds. Prove an allowed close
   and a denied action. Use viem for signed quotes, transaction previews,
   submission and receipt recovery. No retry after ambiguous broadcast until
   the nonce, receipt and invoice tag have been reconciled.
5. **Validate and demo.** Local tests must prove valid close, stale agent
   rejection, replacement acceptance on the same quote, invalid issuer/proof,
   altered terms, duplicate financing, namespace transfer/expiry and atomic
   rollback on slippage. On Sepolia verify real ENS resolution, one governed
   close with a real swap and token transfer, and the denial. Publish the
   required live demo, explorer evidence and both sponsor feedback artifacts.

## Limits and approvals

The shared tag prevents repeat financing only in this settlement contract.
No legal assignment, global lien search, physical delivery verification or
production lending is implied. The demo uses synthetic credentials and test
assets only. ENS registration/role writes, deployments, and testnet spends
require exact approval per AGENTS.md. No credentials belong in this directory.
