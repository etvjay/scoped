# Scoped release checks, 2026-12-06 UTC

Worktree `scoped/self-serve-release`, base `2758047` plus local landing,
browser proving, and loopback origin changes. Node 24.19.0, viem 2.58.10,
Forge 1.7.1, Chromium. No live writes were made.

| Check | Where | Expected and observed |
| --- | --- | --- |
| Loopback origin and operator boundary | Local, 20:19–20:20 UTC | 17 tests passed. Exact Host and browser Origin accepted; mismatches rejected. Existing registrar approval, sandbox budget and original-hash close checks passed. |
| Browser workspace | Chromium loopback fixture, 20:19–20:20 UTC | Local proof generated and attached. Fixture rejects the wrong network, recovers original hashes, distinguishes denial from payout, and exposes sandbox exhaustion. Fixture chain actions do not transfer tokens. |
| Pinned Sepolia fork | Forge at block 12281608, 20:18 UTC | 11 tests passed, zero skips. Fresh BYO and Sandbox contract tenants closed after rotation; stale authority, cross-tenant and rollback checks passed. This did not drive the fork through a browser wallet. |
| Outside-agent CLI | Fresh processes on loopback, 20:19 UTC | Three tests passed. No inherited operator keys. Agent A got `authority_changed` and Agent B confirmed on the unchanged quote and proof. Authority and close effects are fixtures; this is not an independent live agent payout. |
| Public MCP | Railway, 20:19 UTC | Exactly four read tools listed. Submission disabled. `get_quote_and_proof` returned the historical deal `sep-byo-12282750`, deadline 16:17:12 UTC. `preview_close` returned `Quote expired`. No catalog changes. |
| Reference verifier | Tenderly Sepolia read at block 12281470, 20:20:19 UTC | Runtime matched local artifact, Keccak-256 `0x675559519c29f88fa94d52e158700d7f352d2793fa9ee0986cd4af8e9fe91acc`. Historical proof and signatures matched; altered advance and proof rejected. PublicNode did not return the requested historical read. |

## Reproduce

Run from the worktree root with the locked toolchain and matching
`INVOICE_PROOF_DIR` (use the workspace dependency directory in `NODE_PATH`
if the worktree does not have one). The exact Forge invocation and
expected contract tests are in [the pinned fork record](public-invoice-tenant-fork.md).

```sh
node --test invoice-financing/public/{onboarding-http,participant-funding,funding,registrar-worker,sandbox-runtime,close-worker,close-pipeline,agent-api}.test.cjs
CHROMIUM_BIN=/snap/bin/chromium node invoice-financing/public/web/test-browser.cjs
env -i PATH="$PATH" HOME="$HOME" NODE_PATH="$NODE_PATH" node --test invoice-financing/public/agent-api.test.cjs
INVOICE_PUBLIC_MCP_TEST_URL=https://invoice-mcp-production-00f5170d.up.railway.app/mcp \
  node --test --test-name-pattern='MCP handshake' invoice-financing/public/public-mcp-server.test.cjs
SEPOLIA_RPC_URL=https://sepolia.gateway.tenderly.co node invoice-financing/public/check-reference-proof.cjs
```

For the live catalog quote check, call Streamable HTTP tools
`get_quote_and_proof` and `preview_close` with
`{"dealId":"sep-byo-12282750"}`. For the runtime comparison, hash
`eth_getCode` for `0x668548386f06431C4cc4268e5Da0f66984807971` at block
12281470 and compare it with the hash of
`out/Groth16Verifier.sol/Groth16Verifier.json`'s `deployedBytecode.object`.

## Still open

- The browser fixture and contract fork are separate. Two fresh wallets
  have not completed the whole browser-to-fork workflow.
- Registrar, Sandbox treasury, and close approvals are still supplied
  outside the browser. The loopback server is not a public operator
  service. Funding and appointment recovery by original hash still need a
  path when the wallet never returns the hash; the current journal blocks
  another send.
- The public landing remains static. No public app, catalog update,
  live write, push, or merge was performed.
