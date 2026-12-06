# Public invoice MCP on Railway

**Deployed and verified, 2026-12-06 14:10 UTC.** Connect an MCP client via Streamable HTTP at [the Railway `/mcp` endpoint](https://invoice-mcp-production-00f5170d.up.railway.app/mcp). Railway reported `SUCCESS` for [deployment `05f9547a-6612-45b9-8a2a-1bf33e48534a`](https://railway.com/project/a7e7bb7c-b49e-4915-bba9-81c55828306f/service/8378fe53-02c5-4759-9aa7-d81ff33eb4ba?id=05f9547a-6612-45b9-8a2a-1bf33e48534a); the domain was `ACTIVE` targeting port `8080`. Both external MCP checks passed. No ENS or Sepolia writes were made.

At 13:56 UTC, the initial creation attempt hit Railway's free-plan resource limit. The user then authorized removal of [reed-council](https://railway.com/project/9e28d059-7abd-4989-abe0-7cfb7425ce30). Railway CLI 5.77.2 accepted the deletion request and the project list showed a scheduled deletion (`deletedAt`), not a completed purge. The next dedicated project creation succeeded. `charta-api` was not modified.

## Build and verify

This records the original 0.1.0 deployment; do not build from current
sources using its six-file allowlist. The undeployed 0.2.0 catalog package
has an updated [build and review procedure](public-invoice-catalog.md).

For the original 0.1.0, stage exactly these six files. Run the install in a **copy**, not in the directory that Railway uploads.

```sh
src="$PWD/invoice-financing/public"
stage="$(mktemp -d)"
cp "$src/railway-mcp/package.json" "$src/railway-mcp/package-lock.json" \
  "$src/railway-mcp/railway.json" "$src/public-mcp-server.cjs" \
  "$src/agent-mcp.cjs" "$src/agent-tool-schema.cjs" "$stage/"
smoke="$(mktemp -d)"
cp "$stage/"* "$smoke/"
(cd "$smoke" && npm ci --omit=dev --ignore-scripts &&
  PORT=18787 RAILWAY_PUBLIC_DOMAIN=127.0.0.1:18787 npm start)
```

In another shell at the repository root:

```sh
INVOICE_PUBLIC_MCP_TEST_URL=http://127.0.0.1:18787/mcp \
  node --test invoice-financing/public/public-mcp-server.test.cjs
```

Observed on Node 24.19.0, npm 11.16.0 and MCP SDK 1.32.2: clean install reported 0 vulnerabilities. Both probes passed against the packaged `npm start`: SDK initialization and four read tools, `Deal not found` for an unknown deal, schema rejection, close denial, no `/tools` route, browser Origin rejection and an 8,193-byte request rejected with 413. The local test without `INVOICE_PUBLIC_MCP_TEST_URL` also rejected a nonmatching Host. `npm test` passed; the full invoice JS suite passed 91/91 using the existing matching `INVOICE_PROOF_DIR`.

The service has an **empty public deal catalog**. It does not serve the historical receipt or fresh deals, does not connect to a private store or RPC, and cannot sign, fund or close. The operator loopback entry point is separate.

## Deploy and verify

In a scratch context, create or link the authorized project and add a **new** service. Generate a Railway public domain before uploading and use the platform-provided `PORT` and `RAILWAY_PUBLIC_DOMAIN`. From the scratch context, with resolved IDs and the clean six-file staging directory above:

```sh
railway domain --project "$project" --environment "$environment" --service "$service" --json
railway up "$stage" --path-as-root --project "$project" --environment "$environment" \
  --service "$service" --detach --json -m "Deploy isolated read-only invoice MCP"
railway deployment list --project "$project" --environment "$environment" \
  --service "$service" --json
INVOICE_PUBLIC_MCP_TEST_URL="https://$domain/mcp" \
  node --test invoice-financing/public/public-mcp-server.test.cjs
```

Verify `SUCCESS` for the exact upload ID and both external probe tests before claiming public availability. A shared URL does not establish distinct agent identities. Keep ENS unchanged until explicitly approved; an empty catalog does not verify discovery for usable deals.

For this deployment, use `project=a7e7bb7c-b49e-4915-bba9-81c55828306f`,
`environment=production`, `service=8378fe53-02c5-4759-9aa7-d81ff33eb4ba`
and `domain=invoice-mcp-production-00f5170d.up.railway.app`.
