# Local Streamable HTTP MCP

An independent MCP client must be able to connect to the existing loopback agent server at `/mcp` and use the existing read tools without a stdio bridge. Use the pinned SDK's Streamable HTTP transport with stateless JSON responses. Republishing `/tools` would not speak MCP; a stateful transport adds session management we do not need for reads.

Leave `/tools` and stdio unchanged. The new transport does not expose `submit_acceptance`, even when legacy submission is configured. Accept only loopback authority, requests without browser Origin, and bounded JSON POSTs. Keep hosting, public URLs, ENS changes, and chain writes out of scope. A local connection proves protocol compatibility, not public reachability.
