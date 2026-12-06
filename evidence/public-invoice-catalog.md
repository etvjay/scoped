# Public deal catalog checkpoint

2026-12-06 14:16 UTC, uncommitted worktree. Node 24.19.0, npm 11.16.0,
viem 2.58.10, MCP SDK 1.32.2, public package 0.2.0.

**Verified on Railway at 14:19:16 UTC.** The public endpoint accepted
initialization and returned the exact approved synthetic deal. ENS
remains unchanged. The package accepts
individually selected synthetic Sepolia deals. It does not copy any
database, issuer credential, invoice, witness, pairing ID, or wallet key.
`resolve_deal` and `preview_close` check live Sepolia authority using an
on-chain-only resolver; the server never fetches the discovered URL.
`get_execution_result` returns an explicit error until a verified public
execution record is available, not a guessed status. Close submission
remains disabled.

## Reproduce

From the repo root:

```sh
node --test invoice-financing/public/public-catalog.test.cjs \
  invoice-financing/public/public-mcp-server.test.cjs
npm test
INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof node --test --test-concurrency=3 \
  invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs \
  invoice-financing/proof.test.cjs
```

Observed: the full invoice suite passed **96**, with one opt-in packaged
probe skipped. Separately, the isolated package passed **three** probes
driven against `npm start`, including exact quote/proof field readback
with a synthetic fixture. The clean npm install reported zero known
vulnerabilities. Rotation, mismatch denial, expiry and unchanged typed
acceptance were checked separately over MCP with a fixture Sepolia reader.
The local package fixture did not represent a valid live deal. Live ENS
resolution, verification of a fresh published deal, and public execution
results were not demonstrated.

## Prepare the real release without publishing

Use a trusted, local verified deal store and an explicit list of synthetic
deal IDs. Do not use the historical reference or the test fixture.

```sh
src="$PWD/invoice-financing/public"
stage="$(mktemp -d)"
for f in package.json package-lock.json railway.json; do
  cp "$src/railway-mcp/$f" "$stage/"
done
for f in public-mcp-server public-catalog sepolia-agent-reader agent-api \
  agent-tool-schema agent-mcp agent deal signing; do
  cp "$src/$f.cjs" "$stage/"
done
node "$src/export-public-catalog.cjs" "$absolute_deal_store" "$deal_id" \
  > "$stage/public-catalog.json"
```

The exporter opens the store read-only and prints only the selected
projections. The catalog validates shape and quote binding, not proof
authenticity: use the locally verified `proved_deals` store as the
source. Review the contents before approving transfer; anyone who knows a
deal ID can read its public fields. Do not add the export command, store,
logs, fixture, or private files to the archive.

Make a copy of `stage`, install with `npm ci --omit=dev --ignore-scripts`,
and start it via `PORT=18787 RAILWAY_PUBLIC_DOMAIN=127.0.0.1:18787 npm start`.
Then from the repository root:

```sh
INVOICE_PUBLIC_MCP_TEST_URL=http://127.0.0.1:18787/mcp \
INVOICE_PUBLIC_MCP_EXPECTED_CATALOG="$stage/public-catalog.json" \
  node --test invoice-financing/public/public-mcp-server.test.cjs
```

After authorizing the actual catalog upload, deploy only `stage` to the
existing [Railway service](https://railway.com/project/a7e7bb7c-b49e-4915-bba9-81c55828306f/service/8378fe53-02c5-4759-9aa7-d81ff33eb4ba).
Wait for the exact deployment to succeed and rerun the probe with its
HTTPS MCP URL. Separately verify `resolve_deal` and `preview_close` after
the approved ENS records and delegate are live. Keep published quote
deadlines in mind: expired quotes can be read but cannot be previewed.

## Fresh BYO candidate and approved publication

The exact staged archive is `/tmp/invoice-catalog-release.VWe3VW0B`.
It contains one entry, `sep-byo-12282750`, from
`acme.invoice-financing-sandbox.eth`. SHA-256 of `public-catalog.json`:
`5054ce6e076679cba1cf377395f893d8606fb0ac8775aadef54c8911b1e12eca`.

At Sepolia block 12282750, a local preparation run checked the canonical
tenant deployment receipt, matched the live exporter label and business,
read Uniswap's estimated output (4.680050 test USDC for 0.0001 WETH),
matched the contract quote digest
`0x68564609b4005b44b4f45abe4ed5c8e56b4112b4bb01e4a957d84fe432f87636`,
and stored the quote and proof only after lender-signature and on-chain
Groth16 verification. The signed advance is 1 test USDC and expires at
2026-12-06 16:17:12 UTC. The export command reproduced the intended
projection byte-for-byte, and three local network probes against `npm
start` passed with that exact projection. No live payout or ENS write
occurred.

The exact approved archive was then deployed to the existing [Railway
service](https://railway.com/project/a7e7bb7c-b49e-4915-bba9-81c55828306f/service/8378fe53-02c5-4759-9aa7-d81ff33eb4ba).
[Deployment `9dd865c5-4237-47c5-bc04-7e5a4ea3eb2a`](https://railway.com/project/a7e7bb7c-b49e-4915-bba9-81c55828306f/service/8378fe53-02c5-4759-9aa7-d81ff33eb4ba?id=9dd865c5-4237-47c5-bc04-7e5a4ea3eb2a)
reported `SUCCESS`. The three opt-in HTTPS checks passed using
`INVOICE_PUBLIC_MCP_TEST_URL=https://invoice-mcp-production-00f5170d.up.railway.app/mcp`
and `INVOICE_PUBLIC_MCP_EXPECTED_CATALOG` set to the archived catalog.
The rotation test intentionally skipped in remote mode. HTTPS verified
quote/proof readback, not ENS discovery, close preview, or settlement.
