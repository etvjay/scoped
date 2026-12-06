# Public Invoice Railway MCP Implementation Plan

**Goal:** Verify the invoice MCP over public HTTPS before any ENS update.

**Architecture:** Reuse the existing read-only MCP HTTP adapter behind a dedicated Railway entry point. The deployment has an empty deal catalog and no credentials or signing code path. Do not expose the operator server or its storage.

**Spec:** [Public invoice financing](../specs/2026-12-06-public-invoice-financing-design.md).

- [ ] Add a probe usable against the local server and live URL. Check initialize, the four tool names, unknown deal, invalid input, close denial, rejected browser Origin and absence of `/tools`. Locally also check the Host boundary and request size limit. Observe the probe fail before implementing.
- [ ] Implement `createPublicMcpServer({publicHost})` in `public-mcp-server.cjs`. Reuse the existing tool schemas and input validation. Require the Railway public hostname for `/mcp` and keep the separate operator entry point loopback-only.
- [ ] Stage only the dedicated npm manifest/lock and the runtime modules listed in the hosting evidence. Run a clean `npm ci`, `npm start`, the probe and existing tests. Review the upload contents before using `railway up`.
- [ ] Use a dedicated Railway project, generate its HTTPS domain, confirm the exact deployment reached `SUCCESS`, then run the same probe through that domain. Record deployment and scope in the handoff. Leave ENS and the original reference untouched.
