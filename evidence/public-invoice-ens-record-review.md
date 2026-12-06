# Sepolia agent records: verified publication

The four approved writes mined successfully. A separate Tenderly Sepolia
reader matched all four mined envelopes to the approved digests and
verified both signer and endpoint records at canonical block `12282773`
at 14:23:15 UTC. The first read at block `12282772` preceded the last write.
Total actual gas fee: `895892433672` wei of test ETH.

| Record | Resolver | Block | Transaction |
| --- | --- | ---: | --- |
| Agent A address | `0x678639d2997267336B0c3CB9c057570B101cB389` | 12282767 | [Receipt](https://sepolia.etherscan.io/tx/0xca7aa4362129fb0c592ad410a1b66467dd55f3002df336db62f4d5d51a984d6a) |
| Agent A endpoint | `0x678639d2997267336B0c3CB9c057570B101cB389` | 12282769 | [Receipt](https://sepolia.etherscan.io/tx/0xff9d087eefd2145e8ff5b29eca063ff2aef6ff91eceb6be92cdfae21f6249c11) |
| Agent B address | `0x2b9f21c0A10809d3354AD70Cb06241f115490196` | 12282771 | [Receipt](https://sepolia.etherscan.io/tx/0xbb1be975e8eba1dbebe167fc779137c70d456b106ef281f847a91910df72a15c) |
| Agent B endpoint | `0x2b9f21c0A10809d3354AD70Cb06241f115490196` | 12282773 | [Receipt](https://sepolia.etherscan.io/tx/0x9821b35e6e0bec08b84bc8184b1fec902fe5265f9b1b15425e1a9c40cc0747ae) |

To repeat independent verification, use Tenderly Sepolia
`getTransaction`, `getTransactionReceipt` and canonical `getBlock` for the
four hashes above. Recompute `registrationDigest` with the mined sender,
target, input, nonce, value, gas and fees. Read coin type 60 and
`agent-endpoint[mcp]` for each name using the shared universal resolver
at block `12282773`.

## Original unsigned review

2026-12-06, Ethereum Sepolia (11155111), pinned simulation block `12282728`.
Node 24.19.0 and viem 2.58.10, uncommitted release working tree.
No transactions had been broadcast at this checkpoint.

Both names already resolve to their intended signer addresses. The
candidate below retains those addresses and adds the same
[`agent-endpoint[mcp]` URL](https://invoice-mcp-production-00f5170d.up.railway.app/mcp)
to both. It is a shared catalog, not two agent-specific services. The
catalog was empty when this batch was simulated; it now serves one
[approved synthetic deal](public-invoice-catalog.md#fresh-byo-candidate-and-approved-publication).
Publishing these records alone would not appoint a delegate or update an
exporter pointer.

| Agent and signer | Operation | Resolver | Nonce | Simulated gas | Exact envelope digest |
| --- | --- | --- | ---: | ---: | --- |
| Agent A `0xc0cfB542975b3c178B6344924608A1dD27c8abB5` | Set address | `0x678639d2997267336B0c3CB9c057570B101cB389` | 2 | 42622 | `0xa95e87932323dbb54bf70260282192834aef4b14202ecc15b2a7026c78c26e9f` |
| Agent A, same signer | Set MCP text | same | 3 | 373664 | `0x11117ccc2b419189736b22e8223fbb6d15bdb124f07d022ccaf71d870f4493e9` |
| Agent B `0x6297ACe4dBA32BF36EbE171D33EE717386538A33` | Set address | `0x2b9f21c0A10809d3354AD70Cb06241f115490196` | 2 | 42622 | `0x8c806d45016f1fdf6601b81a520cee3c33474914ffae2b53569aedca95acb712` |
| Agent B, same signer | Set MCP text | same | 3 | 373664 | `0x2b891894024ea1e50b55a3b6788e9d5e26faa9c40484e2c859cf054438766098` |

Zero ETH value, combined max gas cost **0.002062334 Sepolia ETH** with
a 2 gwei max fee and 0.001 gwei priority fee. The exact unsigned JSON is
`/tmp/invoice-stage-b-records.qQBGV5hS/stage-b-agent-records.json`.
It was generated with `node invoice-financing/public/release-stage-b.cjs plan
<scratch-directory-with-profile> agent-records` using the two signer
addresses as `AGENT_A` and `AGENT_B`, and the URL above as both
`AGENT_A_MCP_URL` and `AGENT_B_MCP_URL`. Do not regenerate a bundle and use
it in place of approved digests.

For each saved step, recompute `registrationDigest(step)`, then run
PublicNode Sepolia `eth_simulateV1` with all four calls in the saved order,
`validation:true`, and block `12282728`. Use the saved sender, resolver,
calldata, nonce, gas and fee fields. Observed: all four returned `0x1`
within their gas caps. This simulated inclusion, not ENS readback after
mining. `npm test` passed; the full invoice JS suite passed 92/92 with the
existing matching `INVOICE_PROOF_DIR`.

## Remaining release gates

1. Feed the public MCP an explicitly published projection of each synthetic
   deal. Verify quote, proof and live authority through the real external
   MCP client. Never copy the operator database or private fields to Railway.
   Do not claim that a shared URL identifies a particular signer.
2. On exact approval, publish the records, read back both names and stage
   the two exporter delegate appointments. The current planner requires
   the records to resolve first; exporter pointers depend on the delegate
   appointments. Keep the sandbox recovery authorization, its allowance and
   its capped funding tied to the same fresh deal.
3. Close both funding modes on Sepolia on exact approval. In the rotation
   path, verify that Agent A pays nothing after rotation and Agent B closes
   on the same lender quote and Groth16 proof. Verify Bloxchain internal
   results, the v3 swap, and the exact payout independently.
4. Render and browser-check the wallet-free fresh receipt, preserve the
   reference receipt's historical label, and prepare source/evidence links,
   sponsor feedback and the walkthrough. Do not publish or submit externally
   without authorization for the final artifact.
