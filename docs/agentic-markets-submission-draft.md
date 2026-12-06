# Agentic Markets submission draft

**Project name:** To be confirmed  
**Concept:** Private invoice financing for agents  
**Category:** DeFi  
**Emoji:** 🔁

**Short description (under 100 characters):**  
Replace the agent, keep the deal. Private invoice financing on Sepolia.

**Demonstration:** Use the hosted browser demo once tested. The [live Railway MCP](https://invoice-mcp-production-00f5170d.up.railway.app/mcp) is a working technical endpoint, not a browser demo. It offers `get_quote_and_proof` for `sep-byo-12282750`. Do not use the design-file transfer link in the form.

## Description

The project is a Sepolia prototype for financing a synthetic invoice without showing the agent the invoice or its exact face value. A lender signs a quote, and a zero-knowledge proof shows that the signed advance is no more than 80% of the hidden face value attested by the demo issuer. The exporter can appoint a different agent without rewriting the quote or generating a new proof. A public read-only MCP already lets an external client discover the current agent through ENS and preview the terms. This is a testnet demo, not a service that verifies real invoices or provides real credit.

## How it’s made

We use Solidity for settlement, Circom and Groth16 for local proof generation, and Node.js, viem and the MCP SDK for the agent interface. ENSv2 names and text records link the exporter to its current agent, and the settlement independently checks who holds the exporter’s live delegate role. The public MCP runs on Railway, serves only approved public deal fields and cannot sign or submit transactions. Bloxchain governed accounts restrict the lender agent to the close action, and the settlement uses a pinned Uniswap v3 WETH-to-test-USDC route to pay the exact signed advance and return any surplus to the lender atomically.

## Track, repository, and prizes

- **Track:** Keep **Continuity** if this submission builds on the pre-event reference, as the current project selection indicates. Ask each teammate to select Continuity in their own Hacker Dashboard. Choose Building from scratch only if the submitted project genuinely meets that track’s fresh-build rules. Show the before/after split: existing reference settlement versus new per-exporter onboarding, ENS discovery and the public MCP, with fresh execution and UI described only once verified.
- **GitHub:** No repository remote is configured in this workspace. Link the actual public repository or repositories after reviewing history, attribution and the publishable file list. Never publish private issuer files, keys, databases, or release journals. Do not invent a GitHub URL.
- **Partner prizes to review:** ENS, ParticleCS/Bloxchain and Uniswap Continuity. The [verified checklist](../agentic-markets-verified-checklist.md) lists the live-demo, source pointers and feedback requirements. Do not select a prize on the strength of a simulated or unverified claim.
- **Still missing:** hosted UI demo, public repo, screenshots, final prize selections and applicable feedback, a 2–4 minute original-speed video, and submission. Fresh payouts and live agent rotation are not complete. The workspace checklist records a **17:00 UTC** deadline on December 6; confirm the dashboard’s countdown.
