# Scoped workspace hosting

The public Vercel site serves the landing and wallet-free replay. A separate
workspace service serves `/workspace.html`, browser assets and
authenticated onboarding and participant routes through a Vercel function.
The public MCP service is not this backend. Do not give Vercel signer keys.

## Vercel

Do not deploy the repository root as the public site. The public release uses
the static build described in `HANDOFF.md`. The local Preview proxy and
rewrites are not part of the published branch. Configure the following
only in an authorized, protected Preview:

- `SCOPED_APP_ORIGIN`: the exact public HTTPS origin, without a trailing slash.
  For Preview, omit it to use the deployment origin from Vercel's
  `VERCEL_ENV` and `VERCEL_URL` system variables. Open the deployment URL
  itself, not an alias.
- `SCOPED_BACKEND_BROWSER_ORIGIN`: the exact browser origin the backend
  accepts. Defaults to the frontend's validated origin. Set it explicitly
  in Preview when the backend is configured with a stable origin.
- `SCOPED_RAILWAY_ORIGIN`: the exact HTTPS workspace service origin,
  regardless of provider. Set it for both build and runtime.
- `SCOPED_PROXY_TOKEN`: a shared random 32–128 character base64url token, also
  configured privately on the backend. Store it as a sensitive variable
  only in the intended environment. Never include it in public build output.

The landing links to the server-backed workspace in a Vercel build with a
configured workspace origin. Otherwise the independent static fallback remains.

## Current VPS preview

The Preview uses a separate protected backend. Keep the backend bound to
loopback behind HTTPS, restrict access to persistent state and configuration,
and keep operator signing keys off the web service. Keep Vercel Deployment
Protection enabled and validate using project access or short-lived
same-project OIDC.

## Railway

Use a separate service with one replica and a persistent writable volume.
Set its Railway Config File path to `/railway.workspace.json`; leave the
existing MCP service configuration unchanged. Install the locked dependencies
including Forge and run `npm run build:workspace-contract` to generate
`out/TenantClose.sol/TenantClose.json`. Run
`node invoice-financing/public/onboarding-http.cjs`. The backend binds on
Railway's `PORT` only when `SCOPED_HOSTED_WORKSPACE=1`; otherwise it stays
on loopback. Set the same `SCOPED_APP_ORIGIN` and `SCOPED_PROXY_TOKEN` as
Vercel. Enable `INVOICE_ONBOARDING_WEB=1` and
`INVOICE_ONBOARDING_PARTICIPANT=1`.

The backend limits proxied POSTs to 60 per minute per process and returns
`429` with `Retry-After`. This is a shared work budget, not per-user
abuse protection. Use a hosting-edge policy before opening general access.

Configure the Sepolia RPC, dedicated registrar address, expiry and issuer
credentials as documented in the [public invoice prototype](../README.md).
Put onboarding, pairing, deal, sandbox budget and close SQLite paths on the
persistent volume, not the application filesystem. Use
`INVOICE_UI_PROOF_DIR` for the exact archived reference bundle. Do not
regenerate a zkey against the existing verifier. Keep file permissions and
backups private. No raw signer or private invoice data belongs in logs.

The proxy does not sign. Registrar, treasury, lender policy, and close
operations still need their existing exact approvals. Do not point this
configuration at the read-only MCP or expose the local operator server.

## First hosted payout rehearsal

Keep the Vercel preview protected and use synthetic invoices and dedicated
Sepolia accounts. Start with a single-deal Sandbox budget: `100000000000000`
wei of WETH (0.0001 test WETH total), up to 1 test USDC of advance, and
no automatic refill. Use a 24-hour exporter cooldown for the rehearsal.
This is a proposed staging configuration, not live capacity.

Set `INVOICE_SANDBOX_ROLES` to the four verified, distinct public role
addresses, `INVOICE_SANDBOX_TREASURY` to the dedicated treasury's public
address, `INVOICE_SANDBOX_CAP` to the budget above,
`INVOICE_SANDBOX_COOLDOWN=86400`, and `INVOICE_SANDBOX_BUDGET_DB` to an
absolute new file in the protected persistent state directory. Do not
reuse an older campaign's budget database. Back up the existing state
before enabling the mode. Keep signer keys out of Vercel and the web
process; use the separate approval-gated operator for chain writes.

Before approving any write, capture the exact unsigned operations:
chain ID 11155111, signer, target, calldata, value, nonce, gas and fee
ceilings, and expected state change. Recheck them against current chain
state. An old quote, receipt, or approval is not a new authorization.
After the rehearsal, reconcile the original hashes and verify the
exporter's test USDC balance and invoice consumption. A pending or
unknown result blocks resend and promotion.

### Edge policy proposal

In Vercel Firewall, log proposed rate-limit matches first. Match only
`POST` requests on the workspace paths `/onboarding/*`, `/participant/*`,
and the direct function route `/api/workspace`. Start with 20 requests
per source IP per 60 seconds per Vercel region. Leave replay, static
page and proof-file GETs alone. Confirm the exact rate rule scope and
pricing in the dashboard before applying it. The VPS's separate
60-POST/minute budget remains in place; this rule is not a substitute
for wallet authorization or the Sandbox budget.

On staging, verify that one source can complete the normal workflow,
exceeding the threshold returns 429, replay and proof downloads still
work, and direct VPS requests still fail. If legitimate use is blocked,
return the edge rule to log mode and use the measurements to tune it.

## Release gates

The local HTTP integration check exercises the application through the
proxy and verifies the backend rejects direct requests. Before production:
verify the selected backend build and protected staging route, persistence
across restart, bounded public request rates, and both full Playwright
browser-to-fork funding paths through verified payout. Review exact
hosting targets and chain write approvals separately.

Keep the existing production Vercel alias on the wallet-free replay until
those gates and the hosted payout rehearsal pass. Record the prior
production deployment before promotion so the alias can be restored.
After promotion, verify the replay and receipt without a wallet, the
workspace's exact production origin, and the independent read-only MCP.
