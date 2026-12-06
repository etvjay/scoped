# Invoice financing demo UI

Build the wallet-free site from the repository root:

```sh
node invoice-financing/ui/build.cjs /tmp/invoice-demo-site
python3 -m http.server 8123 --bind 127.0.0.1 --directory /tmp/invoice-demo-site
```

Open `http://127.0.0.1:8123/`, choose **Open demo**, then advance through
the recorded deal, replacement and outcomes. The receipt is a separate,
shareable page generated from the verified historical artifact. The fresh
BYO checkpoint is separately labeled and is not a live read or a payout.
The site makes no blockchain or wallet requests.

The public display name is not decided. “Invoice financing demo” is a
descriptive label, not a proposed project name.

## Design

The landing and app use the supplied Wrackline tokens, Geist and Geist
Mono (vendored from `geist@1.4.2`, SIL OFL), dark-by-default chrome,
shaped status pills, and shared controls. The landing uses an original
static moonlit SVG rather than Wrackline's WebGL beach and mascot. The
proof panel reads the historical artifact, not the network. The replay
uses Wrackline's sidebar and timeline structure without adding a wallet
widget, and the app has no footer. Calm water and the system's reduced
motion preference stop motion without removing evidence. `?scene=0`
hides the landing illustration but leaves the receipt links in place.

## Checks

```sh
node --test invoice-financing/ui/build.test.cjs
```

For browser checks, make `playwright-core` and `axe-core` available on
`NODE_PATH`, and set `INVOICE_UI_TEST_URL` to the served URL with a trailing
slash. Set `CHROMIUM_BIN` if Chromium is not at `/snap/bin/chromium`.
Run `node --test invoice-financing/ui/browser.test.cjs`. To save screenshots,
set `INVOICE_UI_SHOTS` to an existing directory.
