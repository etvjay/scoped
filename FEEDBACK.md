# Sponsor feedback — ETHGlobal Agentic Markets

Project: **Give the agent the task. Keep control.** (invoice financing with
proofs, ENSv2 discovery, and a governed lender account). Selected partner
tracks: **ENS**, **ParticleCS / Bloxchain**, **Uniswap Foundation**.

Public repository: [github.com/etvjay/scoped](https://github.com/etvjay/scoped).

| Track | Code pointers | Feedback form |
| --- | --- | --- |
| Uniswap | `invoice-financing/` pinned v3 quote + settlement swap | [developers.uniswap.org/hackathon-feedback](https://developers.uniswap.org/hackathon-feedback) — not yet submitted; owner to complete |
| ENS | `invoice-financing/public/namespace.cjs`, `discovery-plan.cjs` | n/a (no published form for this event) |
| ParticleCS / Bloxchain | `invoice-financing/public/governed-provision.cjs`, `InvoiceClose.sol` | [forms.gle/DKkTisEkeEeh7nay7](https://forms.gle/DKkTisEkeEeh7nay7) — answers drafted in `HANDOFF.md`; not yet submitted; owner to complete with X handle |

## Uniswap Foundation — Build with Uniswap

**What we built.** The settlement performs a pinned Uniswap v3
WETH → test-USDC swap on Sepolia: the exporter receives the exact signed
advance and all excess swap output returns to the governed lender in the
same transaction. Quote review exports the pinned route before any
signature, using `@uniswap/sdk-core` 7.22.0 and `@uniswap/v3-sdk`
3.31.11 (`invoice-financing/package.json`; quote path in
`invoice-financing/public/`, settlement in `invoice-financing/InvoiceClose.sol`).

**What worked.** Calldata construction is deterministic, which let us pin,
review, and re-verify the exact swap envelope across restarts — the SDK's
predictability is what made "approve one exact quote" practical.

**Friction and suggestions.**
1. `@uniswap/sdk-core`'s GitHub link points to the archived repository,
   which redirects to the monorepo. During the event this cost us time.
   Please update the npm README metadata to point at the monorepo directly.
2. Quoting requires long `eth_call` executions against the Sepolia quoter.
   Several public RPCs cap or rate-limit those calls, so we had to build a
   split-reader quote check with canonical-block agreement. A documented
   "quote without a signer" path that degrades gracefully on constrained
   RPCs would help smaller teams.

## ENS — Best Integration of AI Agents with ENSv2

**What we built.** Per-exporter ENSv2 subnames on Sepolia: each exporter
registers `<label>.invoice-financing-sandbox.eth` with dedicated registry
and resolver proxies deployed through the ENSv2 factory. Agent discovery
reads a text pointer and an `agent-endpoint[mcp]` record through the
Universal Resolver, and the settlement checks the current delegate
on-chain rather than trusting the discovery record
(`invoice-financing/public/namespace.cjs`, `discovery-plan.cjs`,
`provision.cjs`).

**What worked.** ENSv2's subregistry model let us scope naming rights
precisely: the exporter keeps full control of their subname while the
agent name holder gets no registry roles — exactly the permission shape
an agent-discovery protocol needs. `viem/ens` (namehash, packetToBytes,
universal resolver) was reliable.

**Friction and suggestions.**
1. ENSIP-25, 26, 28 and 31 are all drafts. For an agent-discovery app the
   practical question is "which record keys should an agent publish, and
   which should consumers verify?" A short non-draft recommendation for
   agent pointer/endpoint conventions would remove guesswork.
2. The ENS deployment registry is the only dependable source of Sepolia
   addresses; discovery by inference (e.g. from parent resolvers) failed
   for us. Keeping that registry current for new ENSv2 deployments matters.
3. The ENS CLI states it is not production-ready. We worked around it with
   a viem-based planner; making the CLI's status visible in search results
   would save others the detour.

## ParticleCS — Best Governed Agentic App with Bloxchain

**What we built.** Governed Bloxchain accounts on Sepolia via the official
`BasicFactory` deterministic clone (owner, broadcaster, recovery with a
86400 s timelock), provisioned with the official SDK mint. The lender's
account is scoped to a single close action with an exact WETH allowance;
a stale agent's acceptance is denied on-chain (internal status 6) while
the replacement's close succeeds (status 5) against the same quote and
proof. Both `@bloxchain/sdk` and `@bloxchain/contracts` official
deployed addresses are used (`invoice-financing/public/governed-provision.cjs`).

**What worked.** The broadcaster/recovery split with a timelock maps
directly onto the agent-safety story: the agent can execute, the human
retains recovery, and the denial path is enforced by the account itself —
our recorded denial
(https://sepolia.etherscan.io/tx/0x2345a43e6931a865c41ab389bf7a06930a41fd8bd8738467d30f9a3857784a22)
is the clearest demonstration that governance holds when the wrong agent
tries.

**Friction and suggestions.**
1. The governed mint's proof verification runs around 77 M gas. PublicNode
   reverts an explicit 100,000,000-gas `eth_call` while Tenderly succeeds
   at the same block, so simulation requires a second RPC plus canonical
   block checks. Please document the expected gas envelope and the fact
   that some public RPCs reject the explicit-limit call — this was the
   single hardest provisioning step to verify.
2. The 0.002 ETH fee ceiling we could defend for the mint is ~185x the
   Sepolia base fee but close to RPC gas-price assumptions. A published
   recommended maxFeePerGas for official mints would make review budgets
   reproducible.
3. `resolveOfficialNetwork(catalog, chainId)` plus
   `getOfficialBasicMint` work well, but a single top-level helper that
   returns both factory and implementation for a chain would shorten
   integration code.
