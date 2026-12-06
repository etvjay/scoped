# Self-serve wallet and onboarding preview

This is the local Sepolia workspace. It is not hosted on the public replay site.

If a funding or appointment send loses its response, reconnect the
original signer on Sepolia, copy the original transaction hash from
wallet activity, and use **Verify original wallet transaction**. A
pending or unavailable receipt does not unlock another send. Once
the receipt is verified, recheck funding or appointment before
reviewing the next action. Reviews created before this recovery
feature lack the exact envelope and cannot use this panel.
It uses an injected EIP-1193 wallet, gates both funding choices on Sepolia,
and clears the selection when the wallet account or network changes.
The onboarding panel requests a short-lived wallet signature to review
an exporter name or check an original transaction hash. The explicit
send button requests only the reviewed exporter proxy transaction from
the connected wallet. The page never sends a registrar transaction,
reserves sandbox funds, or persists the signature.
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

Set `INVOICE_UI_PROOF_DIR` to the absolute directory containing the matching
reference `invoice.zkey`, `invoice_js/invoice.wasm`, and `verification.json`
before starting the loopback service. It rejects a different setup. After
issuing a synthetic invoice and reviewing the quote, select **Generate
proof on this device**. The credential stays in memory for the worker;
the app sends only the public proof and lender quote signature when you
select **Attach local proof**. Without the matching bundle, use the local
CLI and import the public proof JSON instead.
Keep its preview ID. If you choose to send the reviewed proxy transaction,
confirm the matching transaction in your wallet. A local journal blocks
another submission until the original hash is verified. It persists the
preview ID and returned hash, not the signed authorization. After a reload,
reconnect and review to restore the original hash; if the wallet returned
no hash, recover it from wallet activity. A browser without Web Locks can
still review and check an original hash, but cannot submit from this page.
Leave the registrar signer unconfigured for a review-only run.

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

The fixture also verifies explicit wallet submission, pending recovery
across reload, and no repeat submission. Run
`CHROMIUM_BIN=/absolute/path/to/chromium node invoice-financing/public/web/test-browser.cjs`
in an isolated development environment. The fixture executes no live
transactions.

For pairing review, also set `INVOICE_ONBOARDING_PARTICIPANT=1` and the
[participant API configuration](../README.md#loopback-participant-api).
Both APIs use the same onboarding store. After the exporter name is
registered, review pairing with the four BYO role addresses. Governed
mint is a separate lender-owner action. For a reviewed settlement
deployment, the exporter can explicitly submit only the exact zero-value
creation transaction. Check its original hash after sending; reenter the
same roles after reloading. The browser will not send again until the
same pairing and hash are verified. If the wallet does not return the
hash, recover it from wallet activity. An unresolved or reverted
deployment needs operator review rather than an automatic resend. The
launcher has no sandbox custody; use BYO if sandbox is unavailable.

The Chromium fixture (December 6, 2026, Chromium 158) also observed
sandbox-disabled fallback, unsigned BYO review, and a pending settlement
receipt checked with the original hash. It did not use a live wallet or
verify a mined settlement. After a verified pairing, enter a face value in
test USDC and select **Issue invoice**. **Print private copy** prints only
the synthetic invoice review, without the issuer signature. **Download private
credential for local proof** exports the CLI-compatible `credential.json`;
move it to a private directory and do not share it with an agent. The page
does not persist the credential in browser storage and clears it when the
wallet or pairing changes. Chromium checked the print layout and the
explicit download payload using a fixture.

Review the quote with an advance and WETH input in wei, then download
`quote.json`. The quote expires after 30 minutes. Use the [local prover
command](../README.md#loopback-participant-api) with the downloaded
credential and quote. Have the lender owner sign the exact `typed` object
from the quote on their own device and save the canonical signature as
JSON with exactly `v`, `r` and `s`. Attach the resulting public
`proof.json` and signature before the quote expires. The page never
uploads the credential or runs a server-side prover. A verified
attachment gives you a deal ID, not a payment receipt or public listing.
Use **Download agent handoff** to export only the deal ID, exporter name,
chain, settlement and reviewed quote digest. Give the appointed agent
that file and the [quickstart](../docs/agent-quickstart.md), not the
credential or an exporter authorization.
The quote review is in memory; do not reload the page before attachment.

After attaching a proof, enter the agent's ENS name and select **Review
or recheck appointment**. The panel displays the one unsigned step, or
the current signer, endpoint, and verified block. It does not submit
appointment transactions or open the endpoint. Recheck after any
separately reviewed write; a failed recheck clears the previous result.

The close panel checks current ENS authority, quote and proof usage, and
funding readiness. With `INVOICE_CLOSE_DB` set to the same close journal
the agent process uses, **Check original result** can distinguish a
denied close from a confirmed payout. Save your deal ID and use the same
exporter wallet and label to recover the result after a reload. These
are reads, not a transaction or a request to pay.

**Review next funding step** checks the stored pairing and quote. BYO
shows the exact allowance or the shortfall to wrap or transfer. The
sandbox reports capacity and the original funding or reclaim hash if
one is journaled. If capacity is exhausted, choose BYO for a new pairing;
an existing sandbox deal cannot change its pairing or funding mode.
Use the separate reviewed operator or lender wallet flow for writes.

Next: connect the remaining funding, governed mint and appointment
wallet steps. See the
[release plan](../../../docs/superpowers/plans/2026-12-06-public-invoice-financing.md).
