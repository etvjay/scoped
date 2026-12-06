# Agentic Markets build resources

Start with the [verified prize matrix and submission checklist](agentic-markets-verified-checklist.md). The official cutoff was **December 6, 2026, 17:00 UTC**; the event listing extends to December 10. Continuity is an entry track at this event, not evidence of a later deadline. Registration status and account-specific dashboard access were not verified.

The [Parallel Ultra output](parallel-ultra-raw.md) is preserved as research, not as the authority on eligibility, specs, or deployments. It missed several official facts, including the exact deadline and ParticleCS. Use this guide and the checklist where they differ. [Parallel run](https://platform.parallel.ai/play/deep-research/trun_97c2e9de8acc4f3c85387184405bdff2).

## What to build and what to prove

| Target | Smallest credible demo | Evidence to retain |
| --- | --- | --- |
| ETHGlobal finalist | One complete, useful user flow | Public-facing demo, repo history, submission confirmation; address technicality, originality, practicality, usability and wow factor per [judging rules](https://ethglobal.com/events/agenticmarkets/info/details#judging-criteria). |
| Hedera Continuity | Add a new Hedera-backed feature to an existing Hedera project | Baseline commit, before/after diff, new demo and any transaction evidence. |
| Hedera Profitable | An independent customer buys one service; the agent pays for an input | Two settled transactions, revenue/cost ledger in consistent units, counterparties and HashScan links. |
| Hedera DeFi | Agent chooses and executes one permitted DeFi action on Hedera | Inputs, policy, execution receipt and observed position or balance change. Add a denied case to demonstrate guardrails. |
| Uniswap Classic / Continuity | Integrate a real route, protocol interaction, hook or tooling feature; for Continuity show the new work | Quote/simulation, actual receipt if execution is claimed, code links and feedback form evidence. |
| ENS | Resolve an agent’s real name and discover its live service from its records | Live demo URL, network, name, resolver reads and records; transactions for registration and updates if performed. |
| Tachi | Deploy a contract and complete one guarded agent flow with test assets | Signet deployment, address, successful action tx, expected denied case if applicable, security note. |
| ParticleCS | Mint a governed account and exercise two policy outcomes | Account and factory addresses, allowed receipt and evidence of on-chain rejection, feedback file and form. |

**Practical three-sponsor path:** ENS identity on Sepolia, Bloxchain account on an officially supported network, and a Uniswap integration on a documented chain and route. Check support at the intersection before planning one atomic action. A separate path for Hedera profitability needs actual Hedera settlement and an independent payer. A Tachi contract alone cannot qualify as a Hedera action. The rules allow selecting at most three partner organizations.

## Resource manifest: all 27 distinct seed links

All entries opened successfully in a direct documentation check. Opening a page does not prove its API or contracts work; this guide notes where anything stronger was checked. Duplicate links in the request are listed once.

### Hedera (9)

| Seed | Use |
| --- | --- |
| [Code snippets](https://github.com/hedera-dev/hedera-code-snippets) | Small runnable examples; start with the service you actually need. |
| [Developer code repo index](https://docs.hedera.com/solutions/tools/code-repo) | Find snippets, demos, and workshop materials. |
| [Developer tooling](https://hedera.com/developer-tooling/) | Discover wallets, SDKs, and infrastructure. |
| [Start building](https://hedera.com/start-building/) | Onboarding hub. |
| [Hedera docs](https://docs.hedera.com/) | Canonical developer documentation. |
| [Scaffold HBAR](https://docs.hedera.com/solutions/tools/scaffold-hbar) | Local contract development, templates and testnet deployment. |
| [Hedera Skills](https://github.com/hedera-dev/hedera-skills) | Workflows, including native-HBAR x402. |
| [Blocky402](https://blocky402.com/) | Hosted x402 facilitator. |
| [Hedera Agent Kit](https://github.com/hashgraph/hedera-agent-kit-js) | Native Hedera actions and agent examples; [registry entry](https://www.npmjs.com/package/hedera-agent-kit) showed `3.8.2` during the check. |

- Get a testnet account from the [Hedera Portal](https://portal.hedera.com/dashboard). Use the native SDK for HBAR/HTS/HCS or the [JSON-RPC relay](https://docs.hedera.com/evm/development/json-rpc) for EVM tooling. The relay lists mainnet `295`, testnet `296`, previewnet `297`, and their Hashio endpoints. Verify successful transactions on [HashScan](https://hashscan.io/).
- For paid APIs, use the [Hedera client guide](https://docs.hedera.com/solutions/ai/x402/pay-with-x402), [facilitator guide](https://docs.hedera.com/solutions/ai/x402/facilitators), [Blocky quickstart](https://blocky402.com/docs/quickstart/) and [API reference](https://blocky402.com/docs/api-reference/). Both hosted capability endpoints directly returned an x402 v2 `exact` Hedera entry: [testnet](https://api.testnet.blocky402.com/supported) and [mainnet](https://api.blocky402.com/supported). Capability discovery is not a payment. Record the challenged asset, payer, amount, verification, successful settlement and HashScan transaction.

### ENS (7)

| Seed | Use |
| --- | --- |
| [ENSIP-25](https://docs.ens.domains/ensip/25/) | Draft registry/name verification; ERC-7930 identifies the registry’s chain and address. |
| [ENSIP-26](https://docs.ens.domains/ensip/26/) | Draft `agent-context` and `agent-endpoint[<protocol>]` text records. |
| [ENSIP-28](https://docs.ens.domains/ensip/28/) | Draft chain-scoped accounts with signed consent. |
| [ENSIP-31](https://docs.ens.domains/ensip/31/) | Draft payment assets and preferred chains via ENSIP-24 data records and ERC-7930. |
| [ENSv2 overview](https://docs.ens.domains/ensv2/overview/) | Registry/resolver architecture and delegated access. |
| [ENS CLI](https://github.com/ensdomains/ens-cli) | Read/write and agent discovery tooling; marked not production-ready. |
| [Building with AI](https://docs.ens.domains/building-with-ai/) | ENS-specific agent tooling entry point. |

Use the [mainnet and Sepolia deployments](https://docs.ens.domains/learn/deployments), not a guessed contract. Ethereum mainnet is chain `1`; Sepolia is `11155111`. Check name registration, resolver and records on the selected network. A draft record format or published deployment does not establish support in every resolver, wallet, or client.

### Tachi (4)

| Seed | Use |
| --- | --- |
| [Tachi EVM docs](https://docs.tachibtc.com/evm/) | Compile, deploy, call and read via Tachi; ERC-20 example. |
| [Tachi MCP](https://mcp-signet.tachibtc.com/) | Hosted auth, capability and rate-limit docs; not proof of a write. |
| [Tachi npm organization](https://www.npmjs.com/org/tachibtc) | SDK, MCP server and TAURUS packages. |
| [TAURUS Vault](https://vault.tachibtc.com/) | Bitcoin-native vault UI, separate from ERC-20 contract storage. |

Use the [Signet faucet](https://faucet.tachibtc.com/signet), [Tachi Remix](https://remix.tachibtc.com/) and [Signet explorer](https://signet.tachibtcscan.com/). Registry pages showed [SDK `0.3.0`](https://www.npmjs.com/package/@tachibtc/tachi-sdk-ts) and [MCP server `0.10.0`](https://www.npmjs.com/package/@tachibtc/tachi-mcp-server). Use the SDK’s documented daemon transport, not an assumed Ethereum JSON-RPC endpoint. Chain ID is `0x54434849`; the EVM guide says Cancun, up to 1,000,000 gas per transaction, and no native BTC value inside contracts. Use test ERC-20 for the demo and verify actual wallet/approval requirements separately.

### Uniswap (6)

| Seed | Use |
| --- | --- |
| [Skills catalog](https://developers.uniswap.org/docs/uniswap-ai/skills) | Official skill list and invocation conventions. |
| [SDKs overview](https://developers.uniswap.org/docs/sdks/overview) | Select v2, v3 or v4; compare with the Trading API. |
| [Trading overview](https://developers.uniswap.org/docs/trading/overview) | Hosted transaction-building API. |
| [Uniswap AI repo](https://github.com/Uniswap/uniswap-ai) | Skill source, manifests and installer. |
| [Old SDK Core repo](https://github.com/Uniswap/sdk-core) | Archived; use [Uniswap/sdks](https://github.com/Uniswap/sdks). |
| [SDK Core npm](https://www.npmjs.com/package/@uniswap/sdk-core) | Shared token, amount and price primitives. |

Use `configurator` and `deployer` for CCA; `copy-trade`, `dca-bot` and `index-bot` for bounded strategy workflows; `liquidity-planner` and `swap-planner` for planning; `pay-with-any-token` for payment conversion; `swap-integration` for execution wiring; `viem-integration` for clients; `v4-security-foundations` for defensive review. Skills do not deploy, audit or guarantee a capability by themselves.

Choose v2 for legacy pairs, v3 for concentrated liquidity, v4 for hooks and singleton accounting. The SDKs build calldata; the Trading API builds routed transaction data, but neither broadcasts for you. Start with the [API quickstart](https://developers.uniswap.org/docs/trading/swapping-api/getting-started) and [chain/token/router matrix](https://developers.uniswap.org/docs/trading/swapping-api/supported-chains). Check approval and Permit2 requirements for the actual route, keep amounts in raw units, preserve expected output and slippage bounds, and simulate then record the receipt if you execute.

### Event (1) and additional resources

- Seed: [official prize page](https://ethglobal.com/events/agenticmarkets/prizes). Also read the [hacker guide](https://ethglobal.com/events/agenticmarkets/info/start), [submission rules](https://ethglobal.com/events/agenticmarkets/info/details), and [resource hub](https://ethglobal.com/events/agenticmarkets/info/resources). The event landing page returned HTTP 500 to direct fetch; the event-specific guides and prize pages were reachable.
- ParticleCS: [developer quickstart](https://docs.bloxchain.app/get-started/developer-quickstart), [SDK setup](https://docs.bloxchain.app/developers/sdk-setup), [supported networks](https://docs.bloxchain.app/introduction/supported-networks), [official deployment catalog](https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json), [SDK `2.0.2`](https://www.npmjs.com/package/@bloxchain/sdk), and [contracts `2.0.0`](https://www.npmjs.com/package/@bloxchain/contracts) as observed. Start from Sepolia if it fits the integration. Prove the rules run on chain, not just in the UI.
- [x402](https://www.x402.org/) and [MPP](https://mpp.dev/) both support HTTP payment flows; their credential and verification formats are not interchangeable. Test matching adapters and routes independently.
- The [checklist](agentic-markets-verified-checklist.md#official-workshop-links) links four official workshop recordings and the ETHGlobal resource hub. The recordings and authenticated forms were not exercised.

Before choosing tracks, confirm deadline and account access in the Hacker Dashboard, pin versions, check supported chain/asset pairs, and verify every address against a canonical catalog and chain state. No deployment or sponsor qualification was demonstrated by this research.
