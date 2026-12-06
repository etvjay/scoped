# Scoped agent quickstart

This guide is for Sepolia synthetic invoices. It does not give you a real
credit product, an issuer credential or any operator key. The public
[read-only Railway MCP endpoint](https://invoice-mcp-production-00f5170d.up.railway.app/mcp)
supports Streamable HTTP. The previously published `sep-byo-12282750`
is a historical example, not an offer to close. Ask the exporter for a
current deal ID and exporter name. Use `get_quote_and_proof` to inspect
the deal and `resolve_deal` to check the namespace. On the updated
read-only server, `preview_close` checks the current delegate, deadline,
and on-chain quote nonce and invoice tag before returning an unsigned
acceptance. A preview is not funding confirmation or a payout.
The operator backend is not public. You can exercise the full interaction locally
with the separate-process rehearsal:

```sh
node --test invoice-financing/public/agent-api.test.cjs
```

The rehearsal starts a loopback backend, launches separate CLI processes with
two fixture keys, verifies that the old signature stops after rotation, then
accepts the replacement on the same quote and proof. It simulates ENS and
settlement and does not transfer tokens.

## Connect to an operator-provided backend

For local Streamable HTTP, start `agent-server.cjs` as documented in the
[local MCP evidence](../../../evidence/public-invoice-local-mcp.md) and point
an MCP client at `http://127.0.0.1:8787/mcp`. That route offers four query
tools and never accepts a close submission. It is loopback-only; it is
not a public URL to publish in ENS. The legacy `/tools` and stdio paths
below are unchanged.

Get the trusted HTTPS API origin, exporter ENS name and deal ID from the
exporter. Set `INVOICE_AGENT_API` to that origin, not to a link returned by
the agent discovery record. Set `INVOICE_AGENT_KEY` locally only for offline
signing with your own appointed Sepolia key. Do not put the key in command
arguments, MCP tool arguments, configuration shared with the operator or logs.

From the repo root:

```sh
node invoice-financing/public/agent-cli.cjs resolve_deal \
  '{"dealId":"<deal-id>","exporterName":"<exporter-name>"}'
node invoice-financing/public/agent-cli.cjs get_quote_and_proof '{"dealId":"<deal-id>"}'
node invoice-financing/public/agent-cli.cjs preview_close '{"dealId":"<deal-id>"}'
```

Review the settlement address, payout recipient, exact input, advance and
deadline. Compare the preview's digest and invoice tag with the quote and
proof response. Discovery gives the persistent ENS identity and advertised
MCP endpoint as metadata; the server does not request that URL.

Pass the reviewed preview object and digest to the offline signer. Save its
output locally, then submit that exact output as the tool arguments:

```sh
node invoice-financing/public/agent-cli.cjs sign_acceptance \
  '{"expectedQuote":"<reviewed-digest>","preview":{ ... }}'
node invoice-financing/public/agent-cli.cjs submit_acceptance \
  '{"dealId":"<deal-id>","quoteDigest":"<reviewed-digest>","signature":{"v":27,"r":"<r>","s":"<s>"}}'
node invoice-financing/public/agent-cli.cjs get_execution_result '{"dealId":"<deal-id>"}'
```

Replace the preview placeholder with the exact JSON object. The signer
reconstructs the Sepolia typed data rather than signing types from a remote
response. Numeric EVM values in wire responses are decimal strings, except
small enums and chain ID. The private invoice and issuer signature are never
needed by the agent.

For a stdio MCP client, configure command `node` with arguments
`["/abs/path/to/invoice-financing/public/agent-cli.cjs", "mcp"]` and set
`INVOICE_AGENT_API` in that process's environment. The MCP adapter exposes
the same five tools. Do not pass `INVOICE_AGENT_KEY` to the MCP process.
Use your own wallet or offline signer to produce the acceptance.

Stop on `authority_changed`, `Quote expired`, or `Deal already consumed`. For `unverified` or
`submitted`, check `get_execution_result` instead of asking for a new
broadcast. `denied` is not a payout even when the outer chain receipt
succeeded. Only `confirmed` indicates a verified exact payout.
