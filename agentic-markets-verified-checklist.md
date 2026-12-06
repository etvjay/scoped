# ETHGlobal Agentic Markets: verified submission checklist

Checked December 6, 2026 against the [official prize listings](https://ethglobal.com/events/agenticmarkets/prizes) and [submission rules](https://ethglobal.com/events/agenticmarkets/info/details).

## Deadline and rules

- **Submit by Sunday, December 6, 2026 at noon EST (17:00 UTC)** through the [Hacker Dashboard](https://ethglobal.com/events/agenticmarkets/home). The [event listing](https://ethglobal.com/events) spans December 3–10; December 10 is not the submission deadline. Late submissions are not accepted.
- Record a **2–4 minute demo** for the dashboard. This is stricter than Hedera’s separate five-minute maximum and also satisfies ParticleCS’s published limit.
- Select up to **three partner organizations**. Multiple tracks from the same partner count as one selection; each track still has its own eligibility rules.
- Classic entries must start fresh during the event. Continuity entries can build on an existing codebase, but must distinguish pre-existing work from substantive new work. Preserve your commit history, attribute reused material, and document AI assistance. If using a spec-driven workflow, include its specs, prompts and planning artifacts.
- For finalist consideration, select the finalist category. Partners judge asynchronously. Check the dashboard for finalist judging instructions.

## Every category on the official prize page

| Category | Awards | What to show |
| --- | --- | --- |
| [ETHGlobal Finalist](https://ethglobal.com/events/agenticmarkets/prizes#finalist-prizes) | Top 10 teams; per-person packages depend on team size | A functional project and demo; be ready for live judging if advanced. |
| [Hedera: Built on Hedera](https://ethglobal.com/events/agenticmarkets/prizes/hedera) | $1,000 split among qualifying projects | Continuity only. Existing Hedera project plus substantive new work. Public repo and before/after README; demo the new work. |
| [Hedera: Most Profitable Agent](https://ethglobal.com/events/agenticmarkets/prizes/hedera) | $4,000 / $2,000 / $1,000 | Agent-controlled Hedera account receives payment for work from an independent counterparty and pays for at least one input. Provide revenue and cost ledger, HashScan transactions, public repo, and demo. Mainnet and HCS ledger are bonuses, not published requirements. |
| [Hedera: Smartest DeFi Agent](https://ethglobal.com/events/agenticmarkets/prizes/hedera) | $4,000 / $2,000 / $1,000 | Agent decides on and executes a DeFi action on Hedera testnet or mainnet. Show the decision and action; document the reasoning flow in the public repo. |
| [Uniswap Foundation: Build with Uniswap](https://ethglobal.com/events/agenticmarkets/prizes/uniswap-foundation) | $1,500 / $1,000 / $500 | Real integration with the Uniswap stack. Public open-source repo, `FEEDBACK.md`, completed [feedback form](https://developers.uniswap.org/hackathon-feedback), and README pointers to integration code. |
| [Uniswap Foundation: Build with Uniswap (Continuity)](https://ethglobal.com/events/agenticmarkets/prizes/uniswap-foundation) | $1,000 / $1,000 | Same sponsor evidence, plus Continuity eligibility and a clear description of new work. |
| [ENS: Best Integration of AI Agents with ENSv2](https://ethglobal.com/events/agenticmarkets/prizes/ens) | $2,000 / $1,500 / $1,000 / $500 | Working live demo, not just a video. Real resolving agent names on Sepolia or mainnet; demonstrate identity or discoverability without hard-coded values. Mainnet is a bonus. |
| [Tachi: Best Agentic App on Bitcoin with Tachi](https://ethglobal.com/events/agenticmarkets/prizes/tachi) | $1,000 / $500 / $250 | Deploy a Tachi contract on Bitcoin Signet and show a working end-to-end flow. Public repo, video, contract addresses and successful explorer transactions; explain autonomy, mocks, offchain work, custody and controls. |
| [ParticleCS: Best Governed Agentic App with Bloxchain](https://ethglobal.com/events/agenticmarkets/prizes/particlecs) | $1,000 / $500 / $250 | Latest public SDK and contracts with official deployment addresses, at least one governed account on a supported network, and both an allowed and an on-chain rejected action. Public repo, root `FEEDBACK.md`, [feedback form](https://forms.gle/DKkTisEkeEeh7nay7) and a note confirming form completion. |

## Integration gotchas confirmed in the docs

- **ENS:** [ENSIP-25](https://docs.ens.domains/ensip/25/), [26](https://docs.ens.domains/ensip/26/), [28](https://docs.ens.domains/ensip/28/), and [31](https://docs.ens.domains/ensip/31/) are all marked **draft**. Verify which records your own app reads and writes. The [ENS CLI](https://github.com/ensdomains/ens-cli) labels itself not production-ready. Use the [ENS deployment registry](https://docs.ens.domains/learn/deployments) for addresses.
- **Tachi:** The [EVM guide](https://docs.tachibtc.com/evm/) documents Cancun rules, chain ID `0x54434849`, a one-million-gas cap per transaction, and **no native BTC value inside contracts**. ERC-20 balances work. Keep Tachi EVM test-token flows distinct from the [TAURUS Vault](https://vault.tachibtc.com/) and confirm what the [hosted MCP](https://mcp-signet.tachibtc.com/) allows before relying on it.
- **Uniswap:** [SDKs](https://developers.uniswap.org/docs/sdks/overview) construct calldata; the [Trading API](https://developers.uniswap.org/docs/trading/overview) handles routing and transaction building. Both leave signing/submission to the app or wallet. The old [SDK Core repository](https://github.com/Uniswap/sdk-core) is archived and points to the [SDK monorepo](https://github.com/Uniswap/sdks); the [npm package](https://www.npmjs.com/package/@uniswap/sdk-core) remains the package reference.
- **Hedera:** Do not assume every [Blocky402](https://blocky402.com/) route accepts native HBAR just because the prize links it. Confirm the network, asset and facilitator together. The [Hedera skills repository](https://github.com/hedera-dev/hedera-skills) separately documents a native-HBAR path with a self-hosted facilitator.
- **Bloxchain:** Start with the [developer docs](https://docs.bloxchain.app/developers), [official deployed addresses](https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json), [`@bloxchain/sdk`](https://www.npmjs.com/package/@bloxchain/sdk) and [`@bloxchain/contracts`](https://www.npmjs.com/package/@bloxchain/contracts). Do not infer compatibility with an unsupported chain from EVM compatibility alone.

## Official workshop links

[Uniswap](https://www.youtube.com/watch?v=QTiIJqsh2Vg) · [ENS](https://www.youtube.com/watch?v=sCr12VXB-Ek) · [Tachi](https://www.youtube.com/watch?v=Xq6Ln77TdNM) · [ParticleCS](https://www.youtube.com/watch?v=VQoCB836xfA) · [ETHGlobal resource hub](https://ethglobal.com/events/agenticmarkets/info/resources)
