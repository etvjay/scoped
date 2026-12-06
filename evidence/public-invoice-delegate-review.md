# Initial delegate appointments: verified on Sepolia

Both approved appointments succeeded. Tenderly Sepolia matched the mined
envelopes and canonical receipts to the approved digests. PublicNode
independently confirmed both `receivables` owners and both settlements'
`currentDelegate()` at block `12282790`, with zero root and child
management roles for Agent A. Verified 2026-12-06 at 14:27:09 UTC.

| Exporter | Block | Transaction | Fee (wei) |
| --- | ---: | --- | ---: |
| BYO | 12282788 | [Receipt](https://sepolia.etherscan.io/tx/0xd539bf36b0fc6ec9238ea1e884f2ffc833404e851358dc3b65f41caba5c898b8) | 301552764990 |
| Sandbox | 12282790 | [Receipt](https://sepolia.etherscan.io/tx/0xe538051b8b0ab0f72faa973ff83c9cf209054e55b97875d2eb84e9116cb0e00b) | 302619491790 |

To reproduce, query `getTransaction` and `getTransactionReceipt` for both
hashes, check each block's canonical hash and recompute `registrationDigest`
from the mined fields. At `12282790`, read `findOwner('receivables')` and
`roles(scope, agentA)` for scopes `0` and `keccak256('receivables')` on both
registries below, and call `currentDelegate()` on the two fresh settlements.

## Original unsigned review

Ethereum Sepolia (11155111), 2026-12-06, block `12282776`.
Both exporters would register `receivables` to Agent A
(`0xc0cfB542975b3c178B6344924608A1dD27c8abB5`), with no registry
management roles. This does not set exporter pointers, change any allowance,
fund the sandbox, or close a deal. Neither call had been sent at review time.

| Exporter signer | Registry | Nonce | Gas cap | Simulated gas | Exact envelope digest |
| --- | --- | ---: | ---: | ---: | --- |
| BYO `0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6` | `0x4EC165A6C8b5157FF85F4999A73B70c8488896D1` | 6 | 339982 | 272478 | `0x35ed70c5d0cb4aee1d9ff5863f22a009921a767eba434700e1e28c19569eb984` |
| Sandbox `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711` | `0x0e8B0d413C94c0F4F01053F17cDcD4b9De97A559` | 3 | 339998 | 272490 | `0x428ac90dc3a84edae79b8958f9387fe7ad3e2c54b51cbde52cc3132b85dc6a22` |

Zero ETH value; maximum combined gas cost **0.00135996 test ETH**.
Max fee 2 gwei; priority fee 0.001 gwei.
The exact unsigned bundle is
`/tmp/invoice-delegate-review.06HPL6Np/stage-b-delegate.json`.
It was generated using Node 24.19.0 and viem 2.58.10:
`node invoice-financing/public/release-stage-b.cjs plan /tmp/invoice-delegate-review.06HPL6Np delegate`.
Both saved digests matched. Replaying the two exact unsigned calls together
via PublicNode `eth_simulateV1` with `validation:true` at block `12282776`
returned `0x1` for both, within gas caps. Before any send, recheck the
saved digests, pending nonces and current simulations without regenerating.

## Exporter pointers: verified on Sepolia

Both approved writes mined at block `12282801`. Tenderly matched both
canonical receipts and exact envelope digests and read back both records.

| Exporter | Transaction | Fee (wei) |
| --- | --- | ---: |
| `acme.invoice-financing-sandbox.eth` | [Receipt](https://sepolia.etherscan.io/tx/0xf798bba615b9ce7879203f77bfbd65cc29fadc0a1f4547e9c7b279c91a943274) | 472074032048 |
| `forge.invoice-financing-sandbox.eth` | [Receipt](https://sepolia.etherscan.io/tx/0x24c71e60ead17ee64422d02b2e815def91f259ae2486689b497b946c01957951) | 472089202172 |

At 14:29:20 UTC, an SDK client connected to the [public MCP](https://invoice-mcp-production-00f5170d.up.railway.app/mcp).
`resolve_deal` with `sep-byo-12282750` and `acme.invoice-financing-sandbox.eth`
returned Agent A and the Railway endpoint. `preview_close` with the same ID
returned Agent A, the published quote digest and a 1 test USDC advance.
Both reads used live Sepolia block `12282803`. No close was submitted.

## Original unsigned pointer review

At block `12282794`, `previewAppointment` yielded one
`set_agent_pointer` per exporter after checking the live delegate and
agent endpoint. `planBundledSteps` pinned the exact envelopes, and
PublicNode Sepolia `eth_simulateV1` with `validation:true` passed both calls.
No pointer transaction had been sent at review time. Both set `invoice-financing.agent` to
`agent-a.invoice-financing-sandbox.eth`.

| Exporter signer | Resolver | Nonce | Gas cap | Simulated gas | Exact envelope digest |
| --- | --- | ---: | ---: | ---: | --- |
| BYO `0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6` | `0x8e810dB1AC44Df56ff9B16a211c6b9bA5d15376e` | 7 | 464874 | 373424 | `0x90d5eb635c7a038e439d1d8845461199715f486dc04ea9e674e0809d4cf480c3` |
| Sandbox `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711` | `0x5070fA2c2b90F55c5fD5b2EcaFE066415188b16f` | 4 | 464890 | 373436 | `0x8cdb36bb049bc25efa803219caa2845dc16aad5dcd4dde88152d0402fc448e0e` |

Zero ETH value, **0.001859528 test ETH** combined gas cap, max fee 2
gwei and priority fee 0.001 gwei. Exact unsigned bundle:
`/tmp/invoice-pointer-review.0R282HVX/stage-b-pointers.json`. Replay those
calls at `12282794` with saved fee, gas, nonce and calldata fields to
reproduce the simulation. This batch does not change delegate authority,
fund a sandbox deal or trigger settlement.
