# Give the agent the task. Keep control.

Let agents handle work that depends on sensitive data without handing over the data or more authority than the task needs.

Invoice financing is the first test. A business seeks an advance without sharing its invoice or exact face value with the agent. The lender signs the offer, a proof checks the advance against a fixed cap, and the settlement checks who can accept. The business can replace that agent without changing the offer or the proof.

> Give the agent proof of what it needs to know and permission to do only what it needs to do.

**Chain:** Ethereum Sepolia (11155111), test tokens only  
**Start here:** [Hosted replay site](https://invoice-financing-demo.vercel.app/) · [Recorded demo](https://invoice-financing-demo.vercel.app/demo.html) · [Transaction receipt](https://invoice-financing-demo.vercel.app/receipt.html) · [Local Sepolia workspace](invoice-financing/public/web/README.md)

## The problem

Giving an agent the invoice and a broad wallet permission is simpler than deciding what it actually needs. It also reveals more data and grants more power than the task requires. This prototype separates the two decisions: prove a fact about the data, then independently check permission for one action.

## How it works

```mermaid
flowchart LR
    Invoice["Synthetic invoice<br/>Issuer knows the face value"] --> Proof["Proof: advance is at most 80%<br/>of the attested face value"]
    Lender["Lender"] --> Quote["Signed quote"]
    Business["Exporter"] --> Delegate["Current settlement delegate"]
    Proof --> Close["Settlement"]
    Quote --> Close
    Delegate --> Close
    Close -->|Checks pass| Payout["Exact signed advance to exporter"]
    Close -->|Old agent attempts to accept| Denied["Denied: no exporter payout"]
```

- **Proof:** A [Circom circuit](invoice-financing/invoice.circom) and Groth16 proof check the ratio against a synthetic issuer's attestation. This does not verify that a real invoice is valid or collectible.
- **Permission:** ENSv2 names support agent discovery. The [settlement](invoice-financing/InvoiceClose.sol) checks the current delegate, not just the discovery record. The lender's governed Bloxchain account is scoped to the close action.
- **Settlement:** The demo uses a pinned Uniswap v3 WETH-to-test-USDC route. The exporter gets the exact signed advance, and any excess swap output goes back to the governed lender in the same transaction.

**Uniswap integration pointers for reviewers:**

- Swap execution and surplus return: [`InvoiceClose.sol` `_payout`, lines 111–124](invoice-financing/InvoiceClose.sol#L111-L124). Pulls the bounded WETH input, approves exactly that amount, calls `exactInputSingle` with `amountOutMinimum` set to the signed advance, resets the approval, pays the exporter the exact advance, and returns any surplus to the governed lender in the same transaction.
- Quote and terms binding: [`InvoiceClose.sol`, lines 101–106](invoice-financing/InvoiceClose.sol#L101-L106). The proof's public signals bind to the signed quote hash, chain, tokens, and advance. The invoice tag and quote nonce are consumed before the swap, so a second close reverts.
- Route and quote pinning: [`settlement-plan.cjs`, lines 4–8 and 32–40](invoice-financing/public/settlement-plan.cjs#L4-L40). The Sepolia v3 router and quoter addresses, the 0.05% WETH/test-USDC pool, and a quote check that rejects any estimated output below the signed advance.

## One recorded run

The [wallet-free replay](https://invoice-financing-demo.vercel.app/demo.html) shows a real historical Sepolia run with a synthetic invoice. It does not initiate transactions.

| Step | What happened | Check it |
| --- | --- | --- |
| 1. Replace the agent | The exporter changed the signer without changing the signed quote or the proof. | [Rotation transaction](https://sepolia.etherscan.io/tx/0xe4a56c745421f3e3cd93609feda77c80ff3b960a3ce9bb506a9a407d9b767e54) |
| 2. Try the old signer | The acceptance was denied inside Bloxchain. The exporter received nothing. | [Denial transaction](https://sepolia.etherscan.io/tx/0x2345a43e6931a865c41ab389bf7a06930a41fd8bd8738467d30f9a3857784a22), internal status `6`, block `12281469` |
| 3. Close with the replacement | The replacement used the same quote and proof. The exporter received **1 test USDC**. | [Payout transaction](https://sepolia.etherscan.io/tx/0x315ed634740a63e11dd2f7ed39ce3eb54e600e90c5326fc7cc21d6a36a401c22), internal status `5`, block `12281470` |

Check the **internal** execution result for the denial. The outer transaction receipt alone does not tell you whether the attempted acceptance ran successfully.

## Verify it yourself

The fastest check needs no wallet, keys, or npm dependencies. With Node.js 24 and Python 3, run from the repository root:

```sh
node --test invoice-financing/ui/build.test.cjs
node invoice-financing/ui/build.cjs /tmp/invoice-demo-site
python3 -m http.server 8123 --bind 127.0.0.1 --directory /tmp/invoice-demo-site
```

Open [the local site](http://127.0.0.1:8123/). This checks the replay build and its recorded evidence, not the live contract. For a separate read-only chain check, see [reference execution verification](invoice-financing/public/README.md). The [agent quickstart](invoice-financing/public/docs/agent-quickstart.md) describes the CLI and MCP paths. The hosted MCP is read-only; it cannot sign or submit a close.

## What's built, and what isn't

| Status | Scope |
| --- | --- |
| Recorded on Sepolia | Agent replacement, denied old acceptance, and exact replacement payout in the reference run. |
| Later recorded payouts | [Bring Your Own](evidence/public-invoice-byo-close-rehearsal.md) and [Sandbox](evidence/public-invoice-sandbox-rotation-staging.md) each paid 1 test USDC on Sepolia. These are evidence, not open deals. |
| Hosted | Static replay and receipt on Vercel, and a separate read-only deal-discovery MCP. Neither hosts the self-serve settlement flow. |
| Local browser workspace | Same-origin loopback preview with wallet review, synthetic invoice issuance, on-device proving when the reference assets are configured, and recovery by original hash. Browser fixtures are not live payouts. |
| Not demonstrated | A fresh end-to-end run in the hosted browser, mainnet use, real credit decisions, invoice authenticity, legal assignment, or global duplicate-financing protection. The demo issuer sees the fields it attests to; settlement amounts and addresses are public. |
| Next | Apply the proof-and-permission pattern to other tasks and deals that depend on sensitive records. Those workflows are not implemented. |

## Documentation and attribution

| Topic | Start here |
| --- | --- |
| Local UI, design, and browser checks | [Replay UI](invoice-financing/ui/README.md) |
| Contracts, verification, and rollout boundaries | [Public invoice prototype](invoice-financing/public/README.md) |
| Architecture and threat assumptions | [Design specification](docs/superpowers/specs/2026-12-06-public-invoice-financing-design.md) |
| Recorded Sepolia evidence | [Public receipt](https://invoice-financing-demo.vercel.app/receipt.html) |

The reference settlement and its later public onboarding, discovery, and replay work are distinct. The integrations use ENSv2, ParticleCS/Bloxchain, Uniswap v3, Circom and snarkjs. Factory Droid assisted with implementation, verification and documentation under the project's direction. The explainer uses HyperFrames and HeyGen narration.

## License

Project-owned code is [MIT licensed](LICENSE). The [generated snarkjs verifier](invoice-financing/test/generated/Groth16Verifier.sol) retains its [GNU GPL notice](invoice-financing/test/generated/COPYING). The bundled [Geist fonts](invoice-financing/ui/vendor/Geist-LICENSE.txt) use SIL OFL 1.1.
