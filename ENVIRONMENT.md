# Agentic Markets build environment

This is a local, Git-initialized research and verification workspace. It is not an application, a hosted Factory Environment, or an on-chain deployment. No sponsor track has been selected.

| Component | Observed baseline |
| --- | --- |
| Host | Linux x86-64; workspace `/root/agentic` |
| Git | `2.55.0` |
| Node.js / npm | `24.19.0` / `11.16.0` |
| Python / uv | `3.14.8` / `0.11.20` |
| Parallel CLI | `1.1.0`; installed with `uv tool install 'parallel-web-tools[cli]'`; Ultra research observed |
| Droid Superpowers plugin | Project scope, upstream v7.0.2 revision `22f0b463e7a5e579904dd6211a520321035526f7` |
| Foundry | Workspace-local `forge` and `cast` 1.7.1 via npm |
| Sponsor SDKs | Exact development dependencies; reproduce with `npm ci --ignore-scripts` |
| Wallets and API credentials | Not configured; local/read-only scope |

### Toolchain smoke evidence

Run `npm test` for SDK loading, Bloxchain catalog access, and the Python evidence checks. Run `npm run audit:build` before using the builder in privileged CI; the current advisory count blocks that gate. `npm run audit:runtime` reports zero advisories because this workspace ships no runtime dependencies or application. Re-audit the actual runtime when an app is added. Do not give the builder production secrets or signing keys.

- `npm ls --depth=0` passed. Hedera SDK and Agent Kit, ENS.js, Tachi SDK, Bloxchain SDK, and viem loaded under Node ESM.
- Uniswap Core and v2/v3/v4 loaded using Node CommonJS `require`. Direct ESM imports failed on upstream module resolution; use the tested entry point or validate a bundler separately.
- Bloxchain's `@bloxchain/contracts/official-deployed-addresses.json` export was readable; root-module import is not supported.
- `npm exec -- scaffold-hbar --help`, `npm exec -- forge --version`, and `npm exec -- cast --version` passed. Tachi MCP started locally with 25 read-only tools in its default regtest configuration; no Signet session or account was configured.
- `npm exec -- cast chain-id --rpc-url https://testnet.hashio.io/api` returned `296`. [Blocky402 testnet capabilities](https://api.testnet.blocky402.com/supported) returned HTTP 200 and advertised `hedera:testnet`. No payment or other write was attempted.
- The workspace has the experimental ENS CLI preview (locked in `package-lock.json`), TAURUS Vault Core, and Anvil 1.7.1. ENS help and Anvil version checks passed.
- Uniswap and Hedera skill packs were installed with Skills CLI, and ENS CLI reported 12 project skills synced. Check `/skills` in a fresh Droid session for discovery; installation alone does not verify activation.
- npm reported 43 development dependency advisories, including 15 high and 2 critical. Treat this as a development setup, not a production-ready dependency set.

### Reproduce on another machine

Install the matching runtime versions or document justified substitutions. From the workspace root, run:

```sh
droid plugin marketplace add 'https://github.com/obra/superpowers@22f0b463e7a5e579904dd6211a520321035526f7'
droid plugin install 'superpowers@superpowers@22f0b463' --scope project
droid plugin list --scope project
python3 -m unittest discover -s tests -v
python3 scripts/check_evidence.py
git status --short
```

The plugin should show **Enabled** for project scope at revision prefix `22f0b463`. In a fresh Droid session, inspect `/skills` for `verification-before-completion` if the current session did not reload installed skills. Read the [pinned upstream verification skill](https://github.com/obra/superpowers/blob/22f0b463e7a5e579904dd6211a520321035526f7/skills/verification-before-completion/SKILL.md) before asserting success. Parallel CLI is not needed to run the evidence checks; if rerunning research, use `parallel-cli login --no-browser` when not authenticated and never log its credentials.

### Add a target network only when needed

Record the network, chain ID (where applicable), canonical RPC or SDK transport, official contracts, faucet, explorer, and confirmation policy in the app's plan. Select references from the [build guide](agentic-markets-build-guide.md). Store secrets outside the repository and commit only named inputs and nonsecret network configuration. Start with an acceptance check that fails on the wrong chain and a read-only verification command.

### Maintain evidence

### Pay a Named Agent CLI

Read-only receipt watcher: set `SEPOLIA_RPC_URL` and run `node scripts/pay-agent.cjs watch-sepolia <tx-hash>`. On the [existing funding transaction](https://sepolia.etherscan.io/tx/0xf14f4aafbc6c286200ae3d95427fdb2205221b8e7ef66c09a7560ecb1ca4f8ad), it emitted watching then success at block 12280546. This was not a transaction submitted by the CLI.

Hedera framework tooling is installed as development dependencies: LangChain, Vercel AI SDK, ElizaOS and ADK adapters at 2.0.1, MCP at 1.1.1, and create-hedera-agent at 0.1.6. The adapters require Node 24.22.1 or another supported line; adapter execution is not verified on the installed 24.19.0. npm reported 91 advisories (31 high, 2 critical) after installation.

Read-only funding check: Sepolia reported 0.1 test ETH; Hedera Mirror Node resolved the alias to [account 0.0.11757749](https://hashscan.io/testnet/account/0.0.11757749) with 100 test HBAR. Bitcoin Signet showed 500,000 satoshis pending and zero confirmed at the faucet address. That does not prove Tachi VTXO availability. Four CLI tests and seven evidence tests passed; the five-sponsor transaction path was not exercised live.

`node scripts/pay-agent.cjs demo agent.eth` emits JSON Lines for the five-stage local simulation. Add `--deny` to exercise the policy rejection; it exits 1 before settlement or anchoring. `node --test tests/pay-agent.test.cjs` covers both flows and verifies live execution refuses to run.

This is not a live transaction implementation. The demo uses SDK primitives for name normalization, token amounts and HBAR amounts, plus the Bloxchain deployment catalog and a local receipt digest. It does not resolve ENS records, swap, enforce on-chain policy, settle x402, or write to Tachi. Live execution requires those adapters, a compatible Uniswap/Bloxchain testnet route, funded testnet signers, and a deployed Tachi receipt target.

The separate read-only command `SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com node scripts/pay-agent.cjs preflight agent.eth` reached chain 11155111 but returned a null address and exit 1. Use a name registered and resolving on Sepolia. Uniswap and Bloxchain both document Sepolia support; a specific swap route and governed account are not verified.

Fresh receipt fixture: `FOUNDRY_SRC=fixtures FOUNDRY_TEST=fixtures npm exec -- forge test --evm-version cancun` passed both tests, covering storage, same-author replay rejection, and zero-digest rejection. This ran in Forge's local VM, not on Tachi Signet. No public contract address or transaction ID exists.

Use [the evidence instructions](evidence/README.md) and run `python3 scripts/check_evidence.py`. This is an offline completeness check, **not** a receipt or explorer check. An empty deployment list means no deployment has been recorded. The live proof is the attached receipt/state result and reproducible verification steps.
