# Wrackline adaptation: local UI evidence

Verified 2026-12-06 14:58 UTC against the local workspace build.
Chromium 158.0.8127.88, Node 24.19.0, Playwright Core 1.65.2, axe-core
4.14.1. Build and serve the site using
[the UI README](../../invoice-financing/ui/README.md).

| Check | Expected | Observed |
|---|---|---|
| `node --test invoice-financing/ui/build.test.cjs` | Dark bootstrap, strict CSP, historical evidence | 1 pass |
| UI README token command | Canonical token sync, no off-token colors | 51 tokens in sync; clean |
| `node --test --test-concurrency=1 invoice-financing/ui/browser.test.cjs` | Replay, keyboard focus, receipt, storage, reduced motion, static fallback | 5 pass, 0 failures. 390×844 and 1440×900, both themes; zero reported axe violations, console/page errors, external requests, or horizontal overflow in the checked states. |
| `npm test` | Workspace smoke, Python tests and evidence schema | 7 Python tests passed. Ledger structure valid, not a chain read. |

The browser test follows landing → recorded run → denial and payout →
historical receipt, exercises Back and Restart, and verifies the same
fingerprints across steps. JavaScript-disabled browsing still reaches
the receipt. Screenshots show the [landing](home-dark-1440.png),
[app](demo-dark-1440.png), [mobile landing](home-light-390.png), and
[mobile outcome](outcome-light-390.png). The Wrackline landing and app
were also rendered in Chromium for visual comparison. This is not a
pixel-identical or WebGL replica, a public deployment, or a fresh payout.
