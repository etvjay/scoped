# Public invoice participant backend verification

Revision: working tree, no commits. Node 24.19.0, viem 2.58.10,
snarkjs 0.7.6, official Bloxchain SDK 2.0.2 and contracts 2.0.0.

## Local participant and sandbox checks

On 2026-12-06 at 11:59 UTC, the complete JavaScript invoice test suite
returned **76 passed, 0 failed**:

```sh
INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof node --test --test-concurrency=3 \
  invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs invoice-financing/proof.test.cjs
```

The circuit error lines in this run came from expected over-cap and
changed-witness denial tests. The participant HTTP test used new local
wallets, a new synthetic credential, a separate CLI process to generate a
proof, the matching local Groth16 verification key, and the real deal store.
A changed advance returned HTTP 422 and was not stored. The original quote
and public proof were stored and returned by the real agent HTTP handler.
The test uses a local chain fixture for pricing and verifier dispatch,
not an on-chain tenant. The credential signature and face value were not
returned to the agent.

The backend suite also checked the original pairing deployment hash after
restart, verified appointment resumption from an empty delegate, rejected
extra governed permissions and close targets, and used a real SQLite cap
and a local signer with a simulated funding RPC timeout. That timeout held
capacity and did not re-send; the original matching transfer subsequently
advanced the reservation. These are local tests, not mined funding.

## Live reads only

```sh
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com \
INVOICE_REGISTRAR_ADDRESS=0x35027Ab996bbc273704a89bECa70AFa1EbC03785 \
  node invoice-financing/public/check-participant-preview.cjs
```

Expected: the actual participant executable authenticates a fresh wallet's
request, reads the canonical namespace and detects missing exporter onboarding
without submitting anything. Observed at `2026-12-06T11:57:10.649Z`: HTTP 200,
`onboarding_required`, zero writes. An earlier request through Tenderly
returned 422; the direct read returned `Request exceeds defined limit`.
This remains provider-dependent.

At block `12282128`, PublicNode returned the exact registrar role and
`100000000000000` wei balance, with confirmed and pending nonces both zero.
The new policy reader also returned `true` for the historical reference
governed account at that block. This is not a policy verification for a
public tenant.

## Initial Sepolia staging preview

```sh
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com \
SEPOLIA_SIM_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/initial-bundle.cjs /tmp/invoice-initial-profile.json
```

Observed at `2026-12-06T12:08:24.509Z`, block `12282175`, zero writes: the
planner staged six unsigned transactions (two ENS proxies plus the official
governed mint for each of one BYO and one sandbox path) with pinned nonces,
per-signer worst-case cost, and per-step calldata digests. Every deploy
simulation was re-executed as a plain call on the separate Tenderly reader
and matched its prediction. All three fresh signers had zero balance, so
`ready` was false with the exact shortfall per signer; the BYO solo signer
cap is 205073424000000000 wei (the mint alone is capped at 0.2 ETH with the
official SDK 100M gas floor, while the mined reference mint used 76738267
gas at 1233898 wei effective price, 0.0000947 ETH, tx
`0x456ea5945df3b43b898293ed8aa723801a30b1c51a5a2b730a55570889e804da`).
The preview profile used disposable addresses, so these staged digests are
a mechanics rehearsal, not the release bundle. PublicNode rejected the
~77M-gas mint `eth_call` at this time, which is why the simulation reader
is separate. Fee-bearing simulations also reject fresh balances; previews
use plain calls and compute cost arithmetically.

## Not run

No new exporter registration, governed pair, recovery deployment, funding or
close was broadcast in this work. The onboarding launcher has an opt-in
exact-digest registrar gate, tested locally with a simulated RPC only.
The unsigned participant launcher does not configure live close signers
or sandbox custody.
The independent-agent replacement rehearsal is still local, and neither
fresh Sepolia payout has been observed. No UI or hosting was attempted.
