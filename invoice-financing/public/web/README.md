# Self-serve wallet preview

This page is the first browser milestone, not a complete financing flow.
It uses an injected EIP-1193 wallet, gates both funding choices on Sepolia,
and clears the selection when the wallet account or network changes. It
does not ask for signatures, send transactions, reserve sandbox funds,
or persist wallet state. The verified historical receipt is wallet-free.

From the repository root, serve only the preview directory:

```sh
python3 -m http.server 8786 --bind 127.0.0.1 --directory invoice-financing/public/web
```

Open `http://127.0.0.1:8786/`. With no wallet, the historical link remains
accessible. Connect a test wallet on a different network and verify the
funding controls stay disabled until it switches to Sepolia. Select each
mode, then disconnect the wallet and check that the selection clears.

`node --test invoice-financing/public/web-wallet.test.cjs` covers the
network gate, interrupted connection, and a wallet emitting `chainChanged`
before the switch request resolves. On December 6, 2026, the page was also
opened in headless Chromium 158 with a fixture provider: wallet-free link,
wrong-network gate, Sepolia switch, both choices, and disconnect reset all
passed. This was a UI check, not a live wallet or settlement rehearsal.

Next: use the signed onboarding and receipt APIs, connect pairing and
funding (including sandbox exhaustion and BYO fallback), issue and print
the synthetic invoice, generate the proof locally, and connect authority
and close status. See the [release plan](../../../docs/superpowers/plans/2026-12-06-public-invoice-financing.md).
