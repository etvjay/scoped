# Scoped landing and browser proving, local

Checked December 6, 2026 UTC on the self-serve worktree, base `2758047`
with the browser/proof changes applied. Node 24.19.0, snarkjs 0.7.6 and
Chromium at `/snap/bin/chromium`. The proof worker HTTP test runs against
the real loopback onboarding server. The wallet browser test uses
fixture chain actions and a test-only issuer.

From the worktree root, set `INVOICE_PROOF_DIR` to the original reference
artifacts and make the pinned dependencies, Playwright Core, and axe
available in Node's module path. Build with
`INVOICE_UI_PROOF_DIR="$INVOICE_PROOF_DIR" node invoice-financing/ui/build.cjs /tmp/scoped-release-ui-verify`
and serve that directory on loopback. Set `INVOICE_UI_TEST_URL` to the
resulting origin, then run:

```sh
node --test invoice-financing/ui/{build,browser,proof-assets,proof-browser}.test.cjs
CHROMIUM_BIN=/snap/bin/chromium node invoice-financing/public/web/test-browser.cjs
python3 scripts/check_evidence.py
```

Expected and observed: nine UI and proof checks passed, including desktop
and mobile replay, static workspace fallback, missing bundle rejection,
proof at the 80% cap, rejection of changed issuer and quote signals, and
no network request body from the proving worker. The wallet fixture
passed with the configured bundle and real browser proof attached to the
fixture endpoint. Ledger validation reports 75 checks and 29 deployments.
The validator checks structure, not chain state.

Not checked here: deployed verifier runtime re-read, fresh hosted browser
payout, separate outside-agent fork rehearsal, and live catalog refresh.
No deployment, publication, or Sepolia writes were performed.
