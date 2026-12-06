# Local Streamable HTTP MCP verification

Uncommitted Stage B working tree, Node 24.19.0, MCP SDK 1.32.2.
2026-12-06T13:15:49.040Z: the real server entry point started on
loopback with no signers and fresh local stores. The SDK client initialized,
listed four query tools, and received `Deal not found` for an absent deal.
No public hosting, ENS record writes, or transaction broadcasts.

Reproduce the client integration against a local test server:

```sh
cd /root/agentic
node --test invoice-financing/public/agent-server.test.cjs
```

Expected and observed: 4/4. SDK initialization, listing, a stored
deal's `not_submitted` response, and denial of direct `submit_acceptance`
all passed. Loopback request checks rejected browser origins, unexpected
hosts, oversized bodies (including chunked), malformed JSON, and GET.
The existing `/tools` outcome check also passed. The first run before
implementation returned 404 for `/mcp`.

To exercise the regular server command (leave signing variables unset):

```sh
cd /root/agentic
d=$(mktemp -d)
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com \
  INVOICE_DEAL_DB="$d/deal.db" INVOICE_CLOSE_DB="$d/close.db" \
  node invoice-financing/public/agent-server.cjs
```

Connect a Streamable HTTP MCP client to `http://127.0.0.1:8787/mcp`,
run `tools/list`, and call `get_execution_result` with
`{"dealId":"missing-deal"}`. Expect four tools and `Deal not found`.

`INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof node --test --test-concurrency=3 invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs invoice-financing/proof.test.cjs`
passed 87/87. `npm test` passed.
