# Scoped wallet recovery (local and Sepolia fork)

Checked 2026-12-06 UTC on `scoped/self-serve-release`, base `2758047`
with the local workspace and recovery changes applied. Node 24.19.0,
Anvil 1.7.1, and Playwright Core with Chromium.

From the worktree, with locked dependencies and Playwright available
through Node's module path, start the isolated fork:

```sh
anvil --fork-url https://sepolia.gateway.tenderly.co --fork-block-number 12281608 \
  --chain-id 11155111 --host 127.0.0.1 --port 18573 --silent
```

Then run:

```sh
INVOICE_RECOVERY_FORK_RPC=http://127.0.0.1:18573 node --test invoice-financing/ui/wallet-recovery-browser.test.cjs
node --test invoice-financing/public/web-{submit,funding-submit,appointment-submit,settlement-submit,mint-submit}.test.cjs
CHROMIUM_BIN=/snap/bin/chromium INVOICE_PROOF_DIR=<reference-proof-dir> node invoice-financing/public/web/test-browser.cjs
```

Expected and observed: two Playwright checks pass. Both fixture stages
reject the wrong nonce, retain pending state across reload, and accept
the matching mined receipt. The fork check verifies an actual WETH
wrap after an intentionally lost wallet response: one send,
0.0001 WETH balance increase, hash
`0x1d6f43105f406d4dd267b583d68357f000f73182f0685ba8a86cb24313586228`
at fork block 12281609, WETH
`0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14`. The test reverted
its local snapshot. This hash is not a public Sepolia transaction.

Seven wallet journal tests and the full Chromium fixture passed.
The fixture simulates lost responses on both funding and appointment
sends, then attaches a browser proof and checks fixture close results.
It does not execute an invoice payout. A complete fresh-wallet
browser-to-fork Sandbox and BYO payout remains unverified.
