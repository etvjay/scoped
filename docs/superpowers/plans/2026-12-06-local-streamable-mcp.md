# Local Streamable HTTP MCP Implementation Plan

> **For agentic workers:** Use executing-plans for inline execution.

**Goal:** Connect a standard MCP client to the loopback agent server over Streamable HTTP.

**Architecture:** Route `/mcp` from `createAgentServer` to a stateless transport in `agent-mcp.cjs`. Share the existing tool schemas and invocation path with stdio, but filter write tools from the new transport.

**Tech Stack:** Node 24.19.0, `@modelcontextprotocol/sdk` 1.32.2.

**Spec:** [Local Streamable HTTP MCP](../specs/2026-12-06-local-streamable-mcp-design.md)

## Constraints and validation

- [ ] Add tests in `invoice-financing/public/agent-server.test.cjs` using the SDK client: connect, list read tools, call `get_execution_result`, and explicitly deny a direct `submit_acceptance` request.
- [ ] Test loopback HTTP rejection for browser Origin, unexpected Host, oversized and malformed JSON and unsupported methods. Run `node --test invoice-financing/public/agent-server.test.cjs`, expecting the new tests to fail on missing `/mcp`.
- [ ] Implement the bounded loopback transport. Keep `/tools` and stdio defaults as before. Run the focused tests, expecting no failures.
- [ ] Run `INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof node --test --test-concurrency=3 invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs invoice-financing/proof.test.cjs` and `npm test`. Expect all checks to pass; record the local-only results in the handoff and evidence ledger.
