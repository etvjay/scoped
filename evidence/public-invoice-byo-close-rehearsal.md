# Fresh BYO close rehearsal

On 2026-12-06 at 17:00:25 UTC, the local exact-close review on `ad8351a`
returned **approval required**. No transaction was broadcast. This is a
simulation for the fresh BYO tenant, not the historical reference receipt.

| Field | Reviewed value |
| --- | --- |
| Network | Ethereum Sepolia, chain 11155111 |
| Deal | `sep-byo-19cfb81a2b5e358bec1f1535` |
| Quote digest | `0xa5046ce4ff2d004ffb1c6b4aefa80042de7f0a68a22a16f9ee583b8bb4ea58d1` |
| Quote expiry | 2026-12-06 18:59:00 UTC |
| Settlement | `0x4E6C44Fb459e2C8d468c7B8e861942ff3D3080f4` |
| Governed target | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` |
| Exporter delegate | Agent A, `0xc0cfB542975b3c178B6344924608A1dD27c8abB5` |
| Broadcaster and nonce | `0xb9D812f7ff77d848EEfEDa4DB14FE573658e4f1b`, nonce 3 |
| Local review hash, not a mined transaction | `0x0b757b13cc8d4f358c51e237be39a520874dd5bd48f0c0d461eaefb459090c95` |
| Calldata digest | `0xfe5aaa46b92a2c4618abc87f636160c2c518b9c58bbe5e85b4dcf718e9dfd01f` |
| Gas limit, max fee and tip | 6,487,244 gas; 0.1 gwei max fee, 0.001 gwei max tip |
| Maximum gas cost | 648,724,400,000,000 wei (0.0006487244 test ETH) |
| Transaction value | 0 wei |
| Simulated effects | Swap input 0.0001 test WETH; Bloxchain internal status 5; exact exporter payout 1 test USDC |

**Read-only checks:** PublicNode block `12283470` confirmed Agent A was both
the ENS pointer target and current delegate, the governed account had exactly
0.0001 test WETH in balance and allowance, and the close-only lender policy
matched. The broadcaster had 19,956,664,657,608,768 wei. A prior Tenderly
read hit a 429 and did not complete. At block `12283474`, the replacement
quote digest matched the deployed settlement, the estimated output was
4.670069 test USDC, and the newly generated Groth16 proof passed the
Sepolia verifier. The existing pipeline then checked the lender policy,
funding, signatures, and exact Bloxchain simulation, including payout logs.

**Local reproduction:** Node 24.19.0, viem 2.58.10, matching retained
proving assets. The private staging helper and journals are in
`/tmp/scoped-byo-stage.Lr6KeGE9`; do not publish their contents. The helper
uses `createClosePipeline` with `authorizeBroadcast:()=>false`. It generates
a new quote, so do not rerun it against the existing scratch artifacts:
use a new private scratch directory for a new deal. To reproduce the
sanitized exact review of this attempt from the repository root:

```sh
INVOICE_CLOSE_DB=/tmp/scoped-byo-stage.Lr6KeGE9/close.sqlite \
  node invoice-financing/public/review-close.cjs \
  sep-byo-19cfb81a2b5e358bec1f1535 0xc0cfB542975b3c178B6344924608A1dD27c8abB5
```

Regression command:

```sh
INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof \
  node --test --test-concurrency=2 invoice-financing/public/*.test.cjs \
  invoice-financing/check.test.cjs invoice-financing/proof.test.cjs
```

Result: 96 passed, 0 failed, 1 skipped.

## Approved broadcast and confirmed payout

The user approved this exact envelope. At 17:02:48 UTC, the private
`broadcast.cjs broadcast` helper rechecked nonce 3, quote expiry, fee cap,
funding, current ENS delegate and close-only policy, then simulated the
exact envelope at block `12283486`. It reproduced the 1,000,000 raw test
USDC payout, journaled the attempt, and submitted once.

[Transaction receipt](https://sepolia.etherscan.io/tx/0x0b757b13cc8d4f358c51e237be39a520874dd5bd48f0c0d461eaefb459090c95):
Ethereum Sepolia (11155111), block `12283489`, canonical block hash
`0xe8dfc60de2affd3b98f7c5484690a3130edcc48a1b63eaf81eda5ae018ad42eb`.
The affected settlement and governed account are listed above. PublicNode
and Tenderly independently confirmed the successful receipt at 17:03:43 UTC
via `node /tmp/scoped-byo-stage.Lr6KeGE9/broadcast.cjs verify`, using Node
24.19.0 and viem 2.58.10. The check requires two confirmations, Bloxchain
internal ID 4/status 5, the expected `Financed` event, consumed quote and
invoice tag, and exactly 1 test USDC transferred to
`0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6`.
Both readers matched the pool swap of 0.0001 test WETH for 4.669704 test
USDC and a remaining settlement allowance of zero. Gas used was 5,364,045;
the actual fee was 6,095,824,111,035 wei, below the reviewed cap.

The sandbox close, fresh agent rotation and Railway catalog replacement
were not run.
