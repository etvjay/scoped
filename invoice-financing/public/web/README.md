# Self-serve wallet and onboarding preview

This page is the first browser milestone, not a complete financing flow.
It uses an injected EIP-1193 wallet, gates both funding choices on Sepolia,
and clears the selection when the wallet account or network changes.
The onboarding panel requests a short-lived wallet signature to review
an exporter name or check an original transaction hash. It does not send
wallet transactions, reserve sandbox funds, or persist the signature.
The verified historical receipt is wallet-free.

From the repository root, serve only the preview directory:

```sh
python3 -m http.server 8786 --bind 127.0.0.1 --directory invoice-financing/public/web
```

Open `http://127.0.0.1:8786/`. With no wallet, the historical link remains
accessible. Connect a test wallet on a different network and verify the
funding controls stay disabled until it switches to Sepolia. Select each
mode, then disconnect the wallet and check that the selection clears.
The static server does not provide an onboarding API.

To use the onboarding panel, configure the [loopback onboarding
service](../README.md#local-exporter-onboarding-api) and start it with
`INVOICE_ONBOARDING_WEB=1 node invoice-financing/public/onboarding-http.cjs`.
Open `http://127.0.0.1:8788/` and choose a funding mode. Enter an exporter
label and sign the onboarding request to review the exact unsigned step.
Keep its preview ID. If a transaction is submitted separately, use that
preview ID and the original transaction hash to check its status. Do not
resend a pending or unknown transaction. Leave the registrar signer
unconfigured for a review-only run.

`node --test invoice-financing/public/web-wallet.test.cjs` covers the
network gate, interrupted connection, and a wallet emitting `chainChanged`
before the switch request resolves. On December 6, 2026, the page was also
opened in headless Chromium 158 with a fixture provider: wallet-free link,
wrong-network gate, Sepolia switch, both choices, and disconnect reset all
passed. This was a UI check, not a live wallet or settlement rehearsal.

The signed review and original-hash recovery also passed in Chromium 158
using the real loopback HTTP routes and a generated fixture signer.
The fixture backend recovered the typed signer, returned a pending
transaction result, and verified that disconnect cleared the preview
and hash. No live wallet, registrar write, or transaction was used.
Recheck the API and wire contract with
`node --test invoice-financing/public/web-onboarding.test.cjs invoice-financing/public/onboarding-http.test.cjs`.

Next: add explicit wallet submission, connect pairing and funding
(including sandbox exhaustion and BYO fallback), issue and print
the synthetic invoice, generate the proof locally, and connect authority
and close status. See the [release plan](../../../docs/superpowers/plans/2026-12-06-public-invoice-financing.md).
