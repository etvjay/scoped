# Scoped hosting split

Approved: Vercel serves the landing and replay and forwards the same-origin
workspace through a narrow function to a separate Railway service. The
Railway service uses persistent SQLite storage and pinned public proving
assets. The browser does not contact Railway directly. The existing read-only
MCP remains separate. Exporter wallet authorization and exact operator
approvals remain required; a proxy credential only authenticates the hop.

Keep the local entry point loopback-only by default. In hosted mode require a
configured HTTPS browser origin and proxy credential, and reject direct requests
before parsing payloads. Never forward caller-provided destinations, cookies or
operator credentials. Refuse upstream redirects. Limit JSON bodies and apply
private no-store caching. Do not give Vercel operator signing keys.

Verify the hosted-shaped path locally, then run fresh browser-to-fork settlement
for Sandbox and BYO, including denial and recovery. Deployment and any public
chain writes require exact target review. Preserve the wallet-free replay.
