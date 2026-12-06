# Fresh sandbox close and rotation staging

Checked 2026-12-06 at 17:09:50 UTC, on `ad8351a` with a private local
helper, Node 24.19.0 and viem 2.58.10. **No broadcast.**

The [sandbox settlement deployment](https://sepolia.etherscan.io/tx/0xbae26b47dc6f752c8f893ca62d471fef6ced645c0ab29892f1d3565c6cc419d4)
at block `12282545` has address `0x21CCE2428D3995003d09eE7b9b8d51941d195B27`;
the reviewed creation calldata matched the canonical receipt. PublicNode
confirmed the sandbox governed account `0xA30Babf7B3c733b480b955C2Ad05104684653f9f`
has zero WETH and an exact 0.0001 WETH settlement allowance, the close-only
lender policy matches, and the treasury holds 0.0003 test WETH. Agent A
remains the ENS pointer target and live delegate; Agent B resolves to a
distinct signer.

At block `12283511`, deal `sep-sbx-35541fc247c88b44f6d63ad7` passed the
tenant quote digest and on-chain Groth16 verifier checks. Quote digest:
`0x53c3211d54539d46d675cb911240d2776cba81b8264e27086afc27455a139e85`.
The quote is for 1 test USDC and 0.0001 test WETH, expires at 21:08:12 UTC,
and the pinned market estimate was 4.669689 test USDC. Agent A signed a
local typed acceptance before any rotation. No quote was published.

## Simulated envelopes awaiting exact approval

Both use Ethereum Sepolia (11155111), zero ETH value, 0.1 gwei max fee and
0.001 gwei max tip. Neither envelope was broadcast.

| Step | Signer / nonce | Scope | Simulated block | Maximum gas cost | Review digest |
| --- | --- | --- | --- | --- | --- |
| Deploy deal-scoped sandbox recovery | `0xbAC18364097cfC7724B216CB0b47144ec4BDF90E` / 1 | Recovery may reclaim only this quote's unused 0.0001 test WETH to the existing treasury after expiry | `12283515` | 0.0003095813 test ETH | `0xd1c1c4829b4ae003b2d9b8d7cb03a56edda14c468277c8a6078f1f9ae0363726` |
| Unregister Agent A on the sandbox tenant | `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711` / 5 | Sandbox registry `0x0e8B0d413C94c0F4F01053F17cDcD4b9De97A559`; removes `receivables` delegate until a new one is registered | `12283517` | 0.0000219341 test ETH | `0x95b9e09447dedc7d69ac7d1b5c12381f8416458ea3951c9c6ac4dbbf0f0902fb` |

The default treasury-transfer cost cap rejected the recovery deployment
estimate, as expected for a different operation. The reviewed deployment
uses 3,095,813 gas and a separate, proposed deployment limit. No limit
was changed in production. The sandbox treasury transfer is not eligible
until recovery deployment and exact WETH allowance are each mined and
verified. Do not remove Agent A until ready to finish rotation.

Private artifacts: `/tmp/scoped-sandbox-stage.uUTOB3Kj`. The first run of
`stage.cjs` generated the quote and proof using the local retained issuer
and proving assets. `stage.cjs resume` produced the recovery review after
the separate cap was set for rehearsal. `stage.cjs resume rotation`
produced the rotation review. Both exact envelopes returned `0x1` from
PublicNode `eth_simulateV1` with `validation:true`. The helper uses no
broadcast method. Do not regenerate the quote or overwrite its saved
envelopes during rechecks.

## Remaining release gates

1. Deploy and verify recovery, configure its bounded allowance, reserve
   sandbox budget and fund the governed account through the treasury
   worker, checking each receipt before the next linked action.
2. Register Agent B and update the ENS pointer after unregistering Agent A.
   Verify the discovery mismatch fails closed during the transition. Use
   the exact saved quote/proof to prove stale acceptance denial and the
   replacement payout. The normal agent API rejects a stale signer before
   broadcast; a mined denial would require a separately reviewed test of
   the on-chain path. Reconcile the payout against the sandbox budget.
3. Rehearse outside-agent operation through an independently run client
   using public instructions only, and verify the live catalog serves the
   intended current deal. The production website remains a wallet-free
   replay, not the self-serve browser flow in the spec.

## Recovery deployed; bounded allowance staged

The exact recovery deployment approved by the user was rechecked at
Sepolia block `12283524` and broadcast once. It mined on chain `11155111`
at block `12283526`, block hash
`0xca1a848e40ecda8e42b2ca7755c58c7d7d32df59f14ea7596ecdb28548ad50b6`.

- Contract: [`0x4137a0545006B0B5796B9B4b0E0E10e5c44F2372`](https://sepolia.etherscan.io/address/0x4137a0545006B0B5796B9B4b0E0E10e5c44F2372)
- Transaction: [Sepolia receipt](https://sepolia.etherscan.io/tx/0xe097ad8382425fbcfcab706256f7e3619aaf95320a843364cdf7f903ec65e45c)
- Actual fee: 3,998,487,273,916 wei for 2,558,372 gas.

At 17:11:26 UTC, `node /tmp/scoped-sandbox-stage.uUTOB3Kj/recovery.cjs verify`
matched the receipt, exact creation calldata, expected scope and deployed
code on PublicNode and Tenderly. Node 24.19.0 and viem 2.58.10 were used.

At 17:11:50 UTC, `recovery.cjs allowance` using the local signer configuration
staged, but did not broadcast, the following:

- Bloxchain account: `0xA30Babf7B3c733b480b955C2Ad05104684653f9f`.
- Broadcaster: `0x00a0289143D91442f0793EFECBc873C8Cf417b2F`, nonce 3.
- Approval: 0.0001 test WETH to the deployed recovery contract above.
- Maximum gas cost: 0.000240096 test ETH (2,400,960 gas, 0.1 gwei max
  fee, 0.001 gwei max tip); transaction value zero.
- Exact review digest:
  `0xe182f5b9feaa877a52a049a54b5239a20524f0e2ec66f65fe619900387525bff`.
- `eth_simulateV1` at block `12283529` returned successful execution,
  Bloxchain internal status 5, and the exact WETH `Approval` event.

No allowance, treasury funding, delegate change or close was broadcast.

## Allowance mined; treasury transfer staged

The user approved the exact recovery allowance. `recovery.cjs send-allowance`
rechecked it at block `12283534` and sent it once. The [Sepolia allowance
transaction](https://sepolia.etherscan.io/tx/0xa84618784ecf20e0f7aaabf24e5c964264d05ad7af412ff9692c8d1086652728)
mined at block `12283535` on chain `11155111`, block hash
`0x94d1990d816b75c7c9e73cba34d8600bb2f49a972cb2e4f287daf8775e38131a`.
At 17:13:39 UTC, `recovery.cjs verify-allowance` matched the canonical
receipt, exact calldata, Bloxchain internal ID 4/status 5, WETH Approval
log, and live allowance of 0.0001 test WETH on PublicNode and Tenderly.
The governed account is `0xA30Babf7B3c733b480b955C2Ad05104684653f9f`;
the spender is the recovery contract above. The actual fee was
2,886,334,887,229 wei. Node 24.19.0 and viem 2.58.10 were used.

At 17:14:12 UTC, `node /tmp/scoped-sandbox-stage.uUTOB3Kj/recovery.cjs fund-preview`
verified the pairing, lender policy, recovery and both required allowances
through the sandbox runtime. It reserved 0.0001 test WETH locally against
the fixed 0.0003 test WETH budget. The exact simulation at block `12283537`
verified a transfer of 0.0001 test WETH to the sandbox governed account.

| Field | Reviewed treasury transfer |
| --- | --- |
| Network | Ethereum Sepolia, chain 11155111 |
| Treasury signer / nonce | `0xB3f5cB49a450b49225588f9293aBf8DE856E94d2` / 1 |
| WETH contract | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` |
| Recipient | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` |
| Amount | 0.0001 test WETH; zero ETH transaction value |
| Gas cap | 170,333 gas at 0.1 gwei max fee and 0.001 gwei tip; 0.0000170333 test ETH maximum |
| Exact treasury digest | `0x6f83584fb0c8c965affcc4d41ad462f878feecdb3542cbfe865b98d80787df82` |

No treasury transfer, delegate change, or close was sent.

## Treasury transfer mined and reconciled

After the user approved the exact digest above, `recovery.cjs fund-send`
rechecked and simulated it at block `12283571`, then journaled and attempted
the transfer once. [The transfer](https://sepolia.etherscan.io/tx/0xeb30166ae5cc7f848971052a4f14a010c64f258f9f83c6b98a4575c04f855da0)
mined at block `12283574`, hash
`0xa204fab0b720fd176d3892a3c6ae02677b161c7231b31f4337a72127e50e9cfd`.
At 17:22:02 UTC, `recovery.cjs fund-verify` matched the exact transaction,
canonical receipt with at least two confirmations, WETH Transfer log and
post-transfer balances on PublicNode and Tenderly. The governed account
held 0.0001 test WETH, the treasury retained 0.0002 test WETH, and the fee
was 274,301,163,468 wei. The persistent reservation reconciled to `funded`,
not `spent`. These commands used the private helper printed above, with
Node 24.19.0 and viem 2.58.10. No delegate change or close was sent.

At 17:22:51 UTC, a read-only preflight using `rotation-step.json` and the
verified sandbox settlement matched the staged revocation digest, current
Agent A pointer and delegate, Agent B's resolved signer, and exporter
nonce 5. The exact `eth_simulateV1` call at Sepolia block `12283578`
succeeded and used 163,352 of the 219,341 reviewed gas. The preflight
initially omitted the reader's settlement and tenant arguments; the
corrected run used both. Unregistering Agent A still awaits exact approval.

## Agent A revoked and discovery fails closed

After exact approval, the private `revoke.cjs send` helper rechecked and
simulated the reviewed revocation at block `12283585`, journaled it, and
broadcast it once. [The revocation](https://sepolia.etherscan.io/tx/0x4c5ef036084f3f1ed1c7843585edfb7f5ab3158bff1121fe4e6e2e666233a69b)
mined at Sepolia block `12283586`, hash
`0x3bdbd0117310914c52eb27b93aeb32f155d8b0cd5969cfe9404a4f202e1809e6`.
At 17:24:27 UTC, `node /tmp/scoped-sandbox-stage.uUTOB3Kj/revoke.cjs verify`
matched the exact canonical transaction on PublicNode and Tenderly. The
registry and settlement returned no delegate while the ENS pointer still
named Agent A. The production discovery function returned `authority_changed`
against both live readers. The actual fee was 329,868,618,296 wei. This
proves discovery rejected the mismatch, not that a stale close was mined.
Agent B has not been registered and no close was sent.

## Agent B registration staged

At 17:25:48 UTC, `previewAppointment` resolved Agent B, checked ENS
namespace and registry roles, and staged `register_delegate`. The exact
`eth_simulateV1` call at block `12283592` used 174,570 gas and succeeded.
The local preview required the namespace storage reader and a
case-insensitive address comparison; neither failed attempt broadcast.

| Field | Reviewed registration |
| --- | --- |
| Network | Sepolia, chain 11155111 |
| Exporter signer / nonce | `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711` / 6 |
| Registry | `0x0e8B0d413C94c0F4F01053F17cDcD4b9De97A559` |
| Expected `receivables` owner | `0x6297ACe4dBA32BF36EbE171D33EE717386538A33` |
| Value and fee ceiling | Zero ETH value; 215,613 gas at 0.1 gwei max fee and 0.001 gwei tip, up to 0.0000215613 test ETH |
| Review digest | `0x0f3005515f755abb1e82b9ae3e5bac59f8fd653dc3c491fcf88a9c832f8064bc` |

The exact envelope is staged privately as `register-b-step.json`. This
transaction does not update the ENS pointer. No registration was broadcast.

## Agent B registration mined

After exact approval, `revoke.cjs send register-b` simulated the approved
envelope at block `12283597`, journaled it, and broadcast it once. The
[registration](https://sepolia.etherscan.io/tx/0xe5530baeaa87bc13adc114cd6855d86701cf67cfc5f5bb84bb3f6b15a360bfd2)
mined at Sepolia block `12283598`, block hash
`0x58e202fe683ee5aaf3869cef41efef0703e3ef0ae4819df32fac23313db16c18`.
At 17:26:52 UTC, `node /tmp/scoped-sandbox-stage.uUTOB3Kj/revoke.cjs verify register-b`
confirmed the canonical receipt on PublicNode and Tenderly. The registry
and settlement both named Agent B as delegate, while the ENS pointer still
named A. The live discovery function returned `authority_changed` on both
providers. Actual fee: 303,439,319,700 wei. No pointer update or close was sent.

## ENS pointer update staged

At 17:27:15 UTC, `previewAppointment` returned `set_agent_pointer` after
verifying Agent B's appointment. The exact `eth_simulateV1` call succeeded
at block `12283600`, using 59,814 gas. The private review file is
`pointer-b-step.json`; no pointer update was broadcast.

| Field | Reviewed pointer update |
| --- | --- |
| Network | Sepolia, chain 11155111 |
| Exporter signer / nonce | `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711` / 7 |
| Resolver | `0x5070fA2c2b90F55c5fD5b2EcaFE066415188b16f` |
| Record | `invoice-financing.agent` on `forge.invoice-financing-sandbox.eth` |
| New value | `agent-b.invoice-financing-sandbox.eth` |
| Value and fee ceiling | Zero ETH value; 73,748 gas at 0.1 gwei max fee and 0.001 gwei tip, up to 0.0000073748 test ETH |
| Review digest | `0x4f25a3cf1ee7902528cb74688efe5e165abacdd856a1908b878a120b3e20f9a1` |

## ENS pointer update mined

After exact approval, `revoke.cjs send pointer-b` re-simulated the approved
envelope at block `12283609`, journaled it, and broadcast it once. The
[pointer update](https://sepolia.etherscan.io/tx/0x0153d14982f0652f9ab850e70c6c7ebafbaae5ed9ec68f453d06baa914630416)
mined at Sepolia block `12283611`, block hash
`0x052b7994f4e3db7c9538706cb4853d834270693c3abc0a205fa4b93ab23a5c32`.
At 17:30:02 UTC, `node /tmp/scoped-sandbox-stage.uUTOB3Kj/revoke.cjs verify pointer-b`
matched the canonical receipt and verified the pointer, registry owner,
settlement delegate, and discovery signer on PublicNode and Tenderly.
Discovery resolved `agent-b.invoice-financing-sandbox.eth` on both.
Actual fee: 86,017,257,306 wei. No close or stale acceptance was broadcast.

## Stale acceptance and replacement close simulations

At 17:37:34 UTC, the private `close-preview.cjs` helper, run with Node
24.19.0 and viem 2.58.10, verified the funded reservation, exact settlement
allowance, proof, and B's current authority. The normal close preparation
rejected the saved A signature as `Unexpected signer`. Separate
`eth_simulateV1` calls at Sepolia block `12283643` used the same quote and
proof. B's control returned internal status 5 and the exact 1 test USDC
payout. A's attempt had a successful outer call but internal status 6,
ID 5, and returned the hash of `Denied()`. Its simulated post-state kept
0.0001 test WETH in the governed account, left exporter USDC unchanged,
and did not consume the quote or invoice tag.

The exact A envelope is stored privately as `stale-close-step.json`.
It used 4,630,559 gas in simulation. The simulated B control uses the
same current nonce; its live envelope must be prepared again after the
negative test is mined. Neither transaction was broadcast.

| Field | Reviewed stale-acceptance test |
| --- | --- |
| Network | Ethereum Sepolia, chain 11155111 |
| Broadcaster / nonce | `0x00a0289143D91442f0793EFECBc873C8Cf417b2F` / 4 |
| Governed target | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` |
| Value and fee ceiling | Zero ETH value; 6,128,327 gas, 0.1 gwei max fee, 0.001 gwei tip, up to 0.0006128327 test ETH |
| Exact signed transaction hash (not broadcast) | `0x3d0d118d83cc72a7ea01b9417f165f4beeb447c7c85cd4ec25b7489bcb33c3d7` |

## Mined denial and Agent B close review

After exact approval, `close-preview.cjs send-denial` re-simulated the
stored envelope at block `12283657` and journaled it before broadcasting.
The [denial test](https://sepolia.etherscan.io/tx/0x3d0d118d83cc72a7ea01b9417f165f4beeb447c7c85cd4ec25b7489bcb33c3d7)
mined at block `12283662`, block hash
`0xc04f55aca04361d90ab39eb8b07f2955e2032df0f3440245efbc01ac0c334685`.
At 17:41:14 UTC, `close-preview.cjs verify-denial` confirmed on
PublicNode and Tenderly that the outer call succeeded, but Bloxchain
internal ID 5 was denied (status 6, hash of `Denied()`). The quote and
tag remained unused, exporter USDC was unchanged, and the governed
account retained 0.0001 test WETH. The fee was 5,462,151,829,692 wei.
The local close journal reconciled to `denied`.

At 17:41:37 UTC, `close-preview.cjs preview-b` authorized B against the
same quote and proof and staged a new envelope in the close journal.
Simulation at block `12283662` returned internal ID 6/status 5 and paid
1 test USDC. No payout was broadcast.

| Field | Reviewed Agent B close |
| --- | --- |
| Network | Ethereum Sepolia, chain 11155111 |
| Broadcaster / nonce | `0x00a0289143D91442f0793EFECBc873C8Cf417b2F` / 5 |
| Governed target | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` |
| Exporter payout | 1 test USDC to `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711`, using 0.0001 test WETH |
| Value and fee ceiling | Zero ETH value; 6,370,589 gas, 0.1 gwei max fee, 0.001 gwei tip, up to 0.0006370589 test ETH |
| Exact signed hash, not broadcast | `0x2ed291d36164cf5c387fbf3632b35596a62bb4bc5673adb75ac57eb9b5c376ad` |

## Agent B payout mined and sandbox budget reconciled

After exact approval, `close-preview.cjs send-b` verified and simulated
the stored envelope at block `12283676`, journaled it, and submitted it
once at 17:45:00 UTC. The [Agent B close](https://sepolia.etherscan.io/tx/0x2ed291d36164cf5c387fbf3632b35596a62bb4bc5673adb75ac57eb9b5c376ad)
mined on Sepolia at block `12283682`, block hash
`0xdc851c49bc51fb2729f46a5006b78fefbda374b2257a5c51d8acadbbfd0265ad`.
At 17:45:49 UTC, `node /tmp/scoped-sandbox-stage.uUTOB3Kj/close-preview.cjs verify-b`
verified the exact canonical receipt on PublicNode and Tenderly. Internal
ID 6/status 5 paid 1 test USDC to the exporter on the same quote and
proof used in the denied attempt. The v3 pool swapped 0.0001 test WETH
for 4.668018 test USDC. The quote and invoice tag were consumed; the
governed WETH balance and settlement allowance were both zero. The fee
was 5,732,206,214,245 wei. The journal reconciled to `confirmed` and the
persistent budget reconciled to `spent` for 0.0001 test WETH. The deal
was not published or reused.
