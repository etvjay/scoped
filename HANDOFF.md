# Handoff: Public Sepolia invoice financing — Stage B in progress

**Remaining work, ordered (2026-12-06):** The public read-only release is
complete and live. What is left, in order:

1. **Sponsor forms.** The Bloxchain answers are finalized (this file and
   FEEDBACK.md); the owner adds their X handle and submits. The Uniswap
   form content is in FEEDBACK.md but not yet formatted for its form.
   Neither form is submitted.
2. **Merge.** The release branch is pushed but not merged, and local main
   is 5 commits ahead of origin/main. Run the final whole-branch review,
   then decide merge or PR.
3. **Wallet release, gate A (engineering).** Fresh Playwright runs of both
   funding modes (BYO and Sandbox) on the same local Anvil fork through
   the actual approval-gated operator: rotate agent A, old acceptance
   denied on-chain, agent B pays the exporter with the same quote and
   proof; verify balances, budget consumption, and duplicate-close denial.
4. **Wallet release, gate B (approval).** Exact hosted transaction
   approval (signer, calldata, cost ceilings), edge abuse controls, then
   promote the live app over the read-only site. No promotion before
   gate A passes and each transaction is explicitly approved.

**GitHub and Bloxchain feedback (2026-12-06 UTC):** Pushed the sanitized
source to [the release branch](https://github.com/etvjay/scoped/tree/scoped/self-serve-release)
and verified the remote at [the release commit](https://github.com/etvjay/scoped/commit/4770afbc11de976b8a9fe16e8943a2770394982e).
No PR, merge, redeployment, or chain write. The protected Preview proxy,
rewrites, proxy test, and generated `ui/dist/` remain local.
`npm test` passed 2/2 and `npm run test:workspace` passed its smoke tests,
seven Python tests, and structural ledger validation (81 checks,
29 deployments; no chain recheck).

Drafted answers for the [Bloxchain Builder Feedback form](https://forms.gle/DKkTisEkeEeh7nay7).
Use Scoped and the [public repo](https://github.com/etvjay/scoped), Ethereum
Testnet (Sepolia), SDK 2.0.2 and contracts 2.0.0. The recorded run used one
governed lender account with separate roles, an allowlisted close, and an
on-chain denial before the replacement's payout. The recovery timelock
was configured, not a close review window. The main friction was
simulating the governed mint: its proof verification runs about
77 million gas, well above a typical call, so documented gas expectations
and a known-compatible RPC would have saved the most time. Suggested
rating: 3/5. The owner still
needs to enter their X handle, choose whether to opt into follow-up, and
submit the form. **Not submitted.**

**Public read-only release (2026-12-06T22:10:17Z):** The [public site](https://invoice-financing-demo.vercel.app/)
now includes the updated landing, [read-only workspace](https://invoice-financing-demo.vercel.app/workspace.html),
[interactive replay](https://invoice-financing-demo.vercel.app/demo.html), and
[historical receipt](https://invoice-financing-demo.vercel.app/receipt.html).
The workspace explains Sandbox and Bring your own funding but has no wallet,
invoice submission, or payout controls. This is a static web deployment,
not a contract deployment. No Sepolia transaction was sent.

- [Active Vercel deployment](https://vercel.com/jaydearcadians-projects/invoice-financing-demo/8SXToBVUCYh7z5pH9tVchQaDqTBD)
  (`dpl_8SXToBVUCYh7z5pH9tVchQaDqTBD`); previous production
  [rollback deployment](https://vercel.com/jaydearcadians-projects/invoice-financing-demo/Le3GsXFQPd4ocGFQcj7XbKV11ZH7)
  (`dpl_Le3GsXFQPd4ocGFQcj7XbKV11ZH7`). Built with Node 24.19.0
  from release worktree base `2758047` plus uncommitted UI changes.
  Rebuild with `SCOPED_PUBLIC_READ_ONLY=1 node invoice-financing/ui/build.cjs "$STAGE/.vercel/output/static"`
  in a **fresh** staging directory and put `{"version":3}` in
  `$STAGE/.vercel/output/config.json`. The audited upload had 16 static
  files, no functions, no rewrites, and no repository source or environment
  files. Vercel CLI 68.6.0 uploaded it with `deploy --prebuilt --prod --skip-domain`,
  then `promote` activated the public domain. Do not use the repository-root
  Vercel proxy configuration for this release.
- Anonymous production GETs returned 200 and matched all 16 audited files
  byte for byte. `/api/workspace`, `/participant/pair`, `/onboarding/next`,
  `/app.mjs`, `/wallet.mjs`, `/proof/manifest.json`, and `/proof-worker.js`
  each returned 404. The previous protected Preview returned 302, the VPS
  returned 403, and GET on the unchanged MCP endpoint returned 405.
  The short-lived development OIDC token returned 403 against the unpromoted
  production candidate; the byte check ran anonymously after promotion.
- `npm test` passed 2/2. The default loopback Chromium suite passed 5/5.
  The public Chromium suite (`INVOICE_UI_TEST_URL=https://invoice-financing-demo.vercel.app/
  node --test invoice-financing/ui/read-only-browser.test.cjs`) passed 5/5
  on Chromium 158.0.8127.88. It covered both themes at 390 and 1440 px,
  keyboard navigation, Back/Forward with the same sidebar, direct walkthrough
  links, the recorded no-payout outcome and receipt, and the no-JavaScript
  receipt path. It found no axe violations in the tested workspace and
  walkthrough states and no wallet access or client API requests.
  Screenshots: `invoice-financing/ui/dist/public-release-review/`.
- The wallet-enabled release is still gated on browser-to-fork payouts
  for both funding modes and exact hosted transaction approval. No branch
  was pushed or merged.

**Hosted rehearsal and production preflight (2026-12-06T21:57:37Z):** The VPS
workspace service is active. The protected Preview still requires
authentication (302), the VPS rejects anonymous traffic (403), and
the public replay returns 200. The running service configuration has
no Sandbox roles or budget and no registrar approvals. The
[workspace runbook](invoice-financing/public/docs/workspace-hosting.md)
now records the proposed single-deal Sandbox configuration, exact
transaction review requirements, and the staging edge-policy checks.
No edge rule or signer was installed. No transaction was sent, and the
Preview was not promoted. The browser-to-fork payout gate for both
funding paths remains open. Fresh onboarding, participant funding,
and proxy checks passed 8/8; these check guards, not payouts.

**Landing context from the GitHub README (2026-12-06T21:43:32Z):**
The [protected Preview](https://invoice-financing-demo-cd0mdlz6t-jaydearcadians-projects.vercel.app)
leads with delegating work without handing over sensitive records or
granting broad wallet permission. Invoice financing is the first example.
The landing follows one signed offer through the proof, the separate
permission check, and the exact payout. It names the issuer and public
settlement boundaries, and connects the recorded old-agent denial and
replacement's 1 test USDC payout to the existing receipt.
[Vercel deployment](https://vercel.com/jaydearcadians-projects/invoice-financing-demo/CrXWPJ9PSXiNXgKT8EW4crkAGsPU).
`npm test` passed; `node --test invoice-financing/ui/browser.test.cjs`
passed 5/5 against a loopback build. The protected browser check
(`node invoice-financing/ui/workspace-design-browser.test.cjs` with
`SCOPED_DESIGN_PREVIEW` and a short-lived OIDC token on stdin) passed 2/2
at 390px and 1440px. Screenshots: `invoice-financing/ui/dist/context-review/`.
Production returned 200 and the anonymous Preview returned 302.
This deployment did not change the VPS, wallet flow, or chain state.

**Separate problem and privacy sections (2026-12-06T21:27:24Z):**
The [protected Preview](https://invoice-financing-demo-qroyikzhp-jaydearcadians-projects.vercel.app)
uses the [Wrackline landing](https://wrackline-rosy.vercel.app/landing/) as a
structural reference. The problem, invoice example, privacy boundaries,
and agent replacement each get their own section. Privacy distinguishes
the quote and proof the agent sees, the details the issuer attests to,
and the public Sepolia payout. The wallet and VPS were not changed.
[Vercel deployment](https://vercel.com/jaydearcadians-projects/invoice-financing-demo/3nGw6hzsLWL6J3HZAp8bx9T6GAJJ).
The local build and Chromium suite passed (5/5 browser cases). The
protected Preview browser check passed at 390px and 1440px, including
accessibility, no horizontal overflow, and the workspace and replay
fixture. Production returned 200 and anonymous Preview returned 302.
Screenshots: `invoice-financing/ui/dist/privacy-review/`.

**Landing copy and funding guide (2026-12-06T21:20:21Z):**
The [protected Preview](https://invoice-financing-demo-gmmmj0fe2-jaydearcadians-projects.vercel.app)
explains the delegation problem, invoice-financing use case, and why
Scoped checks the proof separately from the agent's permission. It links
to the recorded transaction receipt. The workspace compares Sandbox
and Bring your own before wallet connection, explains the shared
Sepolia gas requirement, and reports that this workspace has no
Sandbox funding configured. No funding configuration or wallet
behavior changed. The `better-writing` skill was installed and used.

A 16-file allowlisted Preview upload (173,349 bytes) passed the Vercel
dry run. The [deployment](https://vercel.com/jaydearcadians-projects/invoice-financing-demo/81pMT18VgQpSsMsY9ZHP9E73vgjE)
is Preview-only and still protected. The VPS retained the same four
SQLite files and permissions after restart. Rollback copy:
`/tmp/scoped-funding-copy-backup.9Tu2oF`. No production deployment
or Sepolia write. Chromium checked the final Preview on mobile (390px)
and desktop (1440px), including axe checks, the guide before wallet
connection, and the wallet and walkthrough fixtures (2/2).
Command: `node invoice-financing/ui/workspace-design-browser.test.cjs`
with `SCOPED_DESIGN_PREVIEW` and the short-lived Preview OIDC token on
stdin. Screenshots: `invoice-financing/ui/dist/copy-review/`.

**Recorded walkthrough stays in the workspace (2026-12-06T21:13:41Z):**
The [protected walkthrough](https://invoice-financing-demo-aoedtqyso-jaydearcadians-projects.vercel.app/workspace.html#walkthrough)
switches only the main content. Neither the sidebar nor the connected
wallet form is recreated. The public replay and receipt remain separate.
`node invoice-financing/ui/workspace-design-browser.test.cjs` reproduced
the unwanted `/demo.html` navigation at both widths, then passed 2/2
locally and 2/2 against the updated protected preview. The check covers
the exact click, sidebar DOM identity, wallet draft and funding choice,
Back/Forward, a fresh deep link, and stepping through the recorded outcome.
The full local wallet fixture also passed. The VPS restarted with the same
four database files and permissions. No new Vercel deployment or chain
write. Rollback copy: `/tmp/scoped-walkthrough-backup.qROv3o`.

**Original in-app design restored in the protected preview (2026-12-06T21:08:52Z):**
[Start on Sepolia](https://invoice-financing-demo-aoedtqyso-jaydearcadians-projects.vercel.app/workspace.html)
now renders the same sidebar, Geist fonts, light/dark palette, moon art,
and controls as the original [in-app replay](https://invoice-financing-demo.vercel.app/demo.html).
The existing live forms are rendered as content in the shared shell. Only
four VPS rendering files changed; the same Vercel deployment, production
replay, wallet logic and MCP remain in place. The service restarted using
the same four SQLite files and permissions. Rollback copy:
`/tmp/scoped-preview-ui-backup.WIpOzf`.

`node invoice-financing/ui/workspace-design-browser.test.cjs` passed 2/2
locally and 2/2 against the protected preview using `SCOPED_DESIGN_PREVIEW`
and the same project's short-lived OIDC token on stdin. Chromium compared
the live workspace against the original at 390px and 1440px in both themes,
and exercised sidebar collapse, keyboard skip, theme persistence,
no-wallet guidance, the fixture wallet's network switch and both funding
choices. No axe violations, overflow, or page errors were observed in the
hosted check. Captures are under `invoice-financing/ui/dist/design-review/`.
The focused HTTP, wallet, build and proxy suite passed 13/13, and
`CHROMIUM_BIN=/snap/bin/chromium INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof
node invoice-financing/public/web/test-browser.cjs` passed the full local
wallet fixture. This update did not exercise live payouts or send chain
transactions. Production replay returned 200; anonymous Preview and direct
VPS requests remained protected (302 and 403).

**Protected Vercel Preview connected (2026-12-06T21:02:04Z):**
[Open the preview](https://invoice-financing-demo-aoedtqyso-jaydearcadians-projects.vercel.app)
with Vercel project access. [Deployment details](https://vercel.com/jaydearcadians-projects/invoice-financing-demo/Boo7UGpEtT2ydSgagJ17qJXYtTxr).
Deployed the allowlisted frontend and proxy snapshot from release worktree
base `2758047` with Vercel CLI 68.6.0, `--environment preview`, and a
Preview-only sensitive proxy token. Deployment Protection stayed on.
With the same project's short-lived OIDC credential, landing, workspace,
manifest, WASM (3,322,893 bytes) and zkey (5,386,560 bytes) returned 200.
Both binary SHA-256 digests matched `ui/prepare-proof-assets.cjs`.
An empty same-origin participant POST reached the VPS and returned 400;
missing and foreign Origin each returned 403. Without Vercel credentials,
the preview returned 302 to authentication; direct unauthenticated VPS
returned 403 and the existing production site returned 200.
Playwright Core opened the protected landing, followed Start on Sepolia,
observed no-wallet guidance and the disabled connect button, then connected
an injected Sepolia fixture wallet and observed the chain check. The
browser got the expected 400 from the API and recorded no page errors.
No wallet signatures, chain writes, or payouts were exercised. No push,
merge, production alias change, or MCP change. Both fresh browser-to-fork
payouts and the public abuse-control review remain release gates.

**Vercel preview prepared, not deployed (2026-12-06T20:56:07Z):** The proxy
validates the exact preview deployment origin and forwards the configured
backend origin on the authenticated hop. The local proxy and static build
checks passed (3/3). Vercel CLI 68.6.0 listed no existing Preview variables
for `jaydearcadians-projects/invoice-financing-demo`. The deployment dry
run reviewed 15 files (171,260 bytes) in
`/tmp/scoped-vercel-preview.YAJlLZ`, with a dependency-free Node 24.x
package and no credentials, proofs, or backend state in the upload.
Reproduce with `vercel deploy --dry --environment preview --project
invoice-financing-demo --scope jaydearcadians-projects --json` from that
directory. Actual preview deployment, hosted browser checks, large proof
asset delivery, and both browser-to-fork payout paths remain unverified.

**VPS HTTPS route verified:** The dedicated backend serves HTTPS and the
Node process binds only to loopback. TLS verified with normal certificate
validation; the direct request and wrong-origin POST returned 403, while
the authenticated workspace and proof manifest returned 200. The existing
VPS site still returned 200. The proxy credential lives only in a protected
local environment file; no Vercel environment or deployment was changed.
The public frontend is not yet connected, and neither payout path has been
verified end to end through the browser.

**VPS staging:** The workspace service is enabled and running with
restricted access to its persistent state.
The workspace and pinned proof manifest returned 200; a foreign browser
Origin returned 403. The service restarted and reopened the same four
database files. It uses a dedicated synthetic issuer with no registrar,
treasury, or close signing keys. Caddy, Vercel, and Railway were not
changed. Public HTTPS routing and fresh browser payout verification remain open.

**Local hosting account preflight:** The authenticated Railway CLI
identified the existing `sepolia-invoice-mcp` project's production
environment. Its only service is the read-only `invoice-mcp`; do not
replace it with the workspace. No local Vercel project link was found.
A local Vercel-mode build generated the correct `workspace.html` link
and the local rewrite targets the workspace proxy. No hosting
resources were modified.

The missing browser-to-fork step is not a Vercel routing issue:
the workspace reports `policy_required` for an unconfigured lender
and `sandbox_approval_required` for an unreserved Sandbox deal.
The browser has no operator submit endpoint. The acceptance harness
must run the real exact-approval operator path against the same local
fork before checking the payout in the browser. Do not substitute
the fixture's paid response or expose the public catalog as a signer.

**Hosting preflight, local:** The dedicated `railway.workspace.json` uses
the pinned TenantClose build, which compiled from source with Solidity
0.8.28. The hosted backend caps proxied POSTs at 60 per minute per
process and returns `429` with `Retry-After`. The 21-test routing and
SQLite suite passed, including reopening onboarding, pairing, sandbox
funding and close state. Chromium passed the wallet fixture. This is
local evidence, not a Railway volume restart or a fresh browser payout.
Vercel authorization and a separate Railway target are not verified.
No hosted service was created or updated.

**Hosted workspace routing, local only:** Added the Vercel routing
adapter and explicit authenticated Railway backend mode. The frontend
forwards only known routes to one configured upstream; the backend
rejects direct unauthenticated requests. The local integration test
streams the workspace through the proxy and sends a participant request
to the guarded backend. See [hosting setup and release gates](invoice-financing/public/docs/workspace-hosting.md).
No Vercel or Railway deployment was created. Persistent hosted packaging,
public request limits and both complete browser-to-fork payouts remain
release gates. No push or merge.

**Playwright original-hash recovery, 2026-12-06 UTC:** Funding and
appointment now save the reviewed transaction before prompting the
wallet. The original signer can paste the hash after a lost response
or reload. The browser checks signer, target, calldata, value, nonce
and mined receipt before clearing a new journal entry. The full
Chromium fixture lost both responses and recovered both. A separate
Playwright run recovered an actual WETH wrap on a local Sepolia fork,
with a 0.0001 WETH balance increase and one send. See the
[reproduction and fork receipt](evidence/scoped-wallet-recovery.md).
This covers the recovery regression, not a fresh browser-to-fork
invoice payout in both modes. No public chain write or release action.

**Release verification checkpoint, 2026-12-06 20:20 UTC:**
[Commands and results](evidence/scoped-release-checkpoint.md): 11 pinned
Sepolia fork tests passed, including fresh BYO and Sandbox contract
tenants after rotation. The loopback Chromium fixture and 17 operator
tests passed; separately launched agent CLI processes with no inherited
operator credentials proved the fixture rotation flow. The live public
MCP still lists four read tools and returns `Quote expired` for the
historical BYO preview. The deployed historical verifier matched the
compiled runtime and accepted the original proof. The browser and fork
checks were separate, so fresh end-to-end browser settlement is still
unverified. Funding and appointment recovery after a wallet response
with no hash still require work. The public operator service is not
deployed. Nothing was pushed, merged, or written to Sepolia.

**Product landing and loopback browser proof, 2026-12-06 UTC:** In
`scoped/self-serve-release` (base `2758047`), the rebuilt landing explains
proof versus permission, links to a clearly labelled static workspace
fallback, and keeps the replay and receipt wallet-free. The optional
loopback prover serves only digest-pinned reference assets. Chromium
generated a Groth16 proof at the 80% cap, rejected an over-cap advance
and changed issuer binding, and sent no witness over the network. A
separate verification rejected the proof against changed quote signals.
The wallet fixture also clicked **Generate proof on this device** and
attached only the public proof with the lender signature. See
[local commands and limitations](evidence/scoped-local-browser-proof.md).
This does not verify a fresh end-to-end browser settlement or authorize
a Sepolia broadcast. The worktree is not hosted, pushed, or merged.

**Fresh profile staged end-to-end; BYO close `Denied()` root-caused (2026-12-06 20:00 UTC):**
Every fresh-profile chain step for the scoped self-serve release is now
mined and verified on two RPC providers (full hashes in
`evidence/public-invoice-fresh-bundle.md`, ledger now 75 checks / 29
deployments; raw receipts in the private `/tmp/scoped-fresh-release.vycNgl`
staging journals 39–49). Registrations: BYO `byo-6ab9cb07e9f9` tx
`0x5745e448f6def980516ac54447f368c35108daf29b85149f897446b396443d0c` at
block 12284040, sandbox `sandbox-a9ccea9ec950` tx
`0x08e6e91ce8d52b70a9ade5c25914e373268ac48d2cdf3b099e068c85ecd3ef19` at
12284079. Settlements (code matched to artifacts on both providers):
BYO `0x0a3bbc5d8cb56b5dcd7589008fcad499d5f43f46` (tx
`0xa1c8ac9933be20c89f7f1dc7e8d816af72358f2bafac583357366ad60a6860ec`,
block 12284102), sandbox `0xfbe9057b843b71ca6875d4fb1b7ff421b78cf1dc`
(tx `0x9c22ba02888e47dd479b210f2e6fad3c65ec89384ee94714661fea066abb7154`,
block 12284104). Lender policies: three governed ops each
(configure_guard, configure_roles, approve_funding) mined ~block
12284193; BYO approve_funding
`0x4701ec7af080543caed0e62a90de8fbeed9d396549ddf523b66857c56c5dfcd6`,
sandbox
`0xfa8954b692c7f4a81129a106159266ff039817037556af470547c03366ad3257`;
`readLenderPolicy` is true for both. Funding: the BYO governed account
holds 0.0001 test WETH with a 0.0001 allowance (byo_wrap at 12284194; a
nonce-advanced re-plan also re-mined the unchanged wrap at 12284201, so
the lender holds 0.0002 WETH — harmless, one send per digest cannot
prevent that; byo_transfer
`0x120f5f9ad986c129cae212799c6b09e5d699ce413c7372e2d726f638970bc272` at
12284206); the treasury wrap
`0x43bbb0305255f7d9b0444a7963eaee385d262f5341f5e150451b6aa452819652`
mined at 12284205 (an earlier "ambiguous" attempt was OOG-classed and
resolved when re-sent directly — same envelope hash mined). Delegates
and ENS pointers mined for both profiles (~12284212–12284221), and
`previewAppointment` via the product's own discovery path returns
`appointed` for both at agent-a's public Railway MCP
(`https://invoice-mcp-production-00f5170d.up.railway.app/mcp`), so no
tunnel is needed. **Still missing: the treasury→sandbox-governed
0.0001 test WETH transfer** (allowance is already 1e14, balance 0), and
the sandbox deal staging must satisfy the `mode:'sandbox'` funding
reservation or use the byo-style lookupPairing path.

**Sepolia fork gas rules + BYO close root cause (2026-12-06 20:00 UTC):**
The live Sepolia fork (reth v2.11.0; block headers now carry
`blockAccessListHash` and `slotNumber`) charges ~207,391 gas for a
transfer that **creates** the recipient account and 12,000 for
non-empty accounts; the old 21,000/80,000 ceilings revert out-of-gas
(mimicking "transfers to empty accounts are impossible"). Third-party
creates succeed at the same blocks, so this is pricing, not a ban. All
fresh top-ups were sized at 250k gas. The staged BYO close rehearsal
(deal `sep-byo-72f60d74905047398a1abd77`, quote digest `0xfccf18f7…`)
failed its exact simulation. Systematic debugging isolated each layer:
quote signature, Groth16 proof, acceptance, close calldata encoding,
and the outer governed meta-tx all verify, and `eth_simulateV1`
returned outer status 1 — the **inner** outcome is status 6 with
selector `0xe3372e2d` = `Denied()` from InvoiceClose (functionHash,
target and requester all matched, so the earlier assertion message was
just the status check). Root cause is **not** the deadline (19:57Z
block time vs 21:48Z expiry): the fresh settlement's private
`config.payout` is `0x71069028a65c33555b35b639522b5ec9dbb1d729` (the
exporter controller; InvoiceClose storage slot 3), while the staged
deal used `terms.recipient = lenderOwner`, and `close()` requires
`t.recipient == config.payout`. The advance therefore goes to the
exporter's payout account and the governed keeps the swap remainder —
the product-correct direction for invoice financing. The 17:00
reference rehearsal only worked because the demo setup makes payout,
controller and lenderSigner one address. Fix is in
`/tmp/scoped-fresh-release.vycNgl/stage-byo-close.cjs` (reads payout
from settlement storage slot 3 and uses it as the quote recipient; an
initialization-order bug in that patch is fixed): next run re-stages a
fresh deal (new quoteDigest, lender signature, proof, acceptance),
re-runs the exact sim to `approval_required`, then broadcasts under the
standing bundle authorization with the usual announcement + two-provider
verification. Debug-harness lessons recorded in §9.

**Self-serve release branch (2026-12-06):** `scoped/self-serve-release`
contains a fail-closed public-catalog preview check and the first browser
milestone: wallet connection, Sepolia network switch, and both funding
choices. The [browser preview](invoice-financing/public/web/README.md)
also signs exporter onboarding requests and offers explicit wallet
submission for exact exporter proxy steps. Chromium exercised a fixture
submission, pending receipt, and reload recovery using the original hash.
The loopback service can recheck completed receipts if the reply was lost.
After exporter registration, the page now reviews a BYO pairing and
checks the original settlement deployment hash. Chromium exercised
sandbox-disabled fallback and pending BYO settlement recovery on the
loopback fixture. After a verified pairing, the page issues a synthetic
invoice, prints a separate review, and offers explicit download of the
private credential for the local CLI. Chromium verified the print view
and the download payload on a fixture. The page also reviews a pinned
quote, exports `quote.json` and attaches only the local CLI's public proof
and the lender signature. Chromium rejected a witness-bearing file before
sending it; the separate participant API integration test runs the actual
local CLI prover. The named-agent panel reviews an unsigned appointment
step or shows the verified ENS appointment at a pinned block; Chromium
also exercised a failed recheck that cleared the earlier result. The
close panel reads current authority, replay state and funding readiness
at a pinned block. With the operator's close journal configured, it can
recover the original close outcome by deal ID. Chromium distinguished
stale authority, a denied close and a payout on fixtures, including a
reload. Funding review displays bounded unsigned BYO steps or sandbox
budget and original-hash status. A persisted SQLite fixture verified
exhaustion and ambiguous funding recovery. The exporter can now submit
the exact reviewed zero-value settlement deployment from the browser.
Chromium exercised the explicit send, pending receipt, and recovery
after reload with no duplicate submission. Governed mint, funding
transactions, ENS appointment writes and close submission still run
through separate operator or signer flows.
The browser exports a minimal agent handoff after proof attachment.
The operator preview now rejects consumed quotes and proof tags at its
pinned authority block, while historical quote/proof reads remain
available. The quickstart documents exact-hash operator approval.
The fresh read-only participant probe passed on PublicNode. A pinned
cross-provider mint simulation has now passed at the exact 100M gas
limit, and all six fresh initial provisioning writes have now mined and verified on both providers (see evidence/public-invoice-fresh-bundle.md and the ledger public-invoice-fresh-provisioning rows): BYO registry 0x37Fd523b2d39a8118e9DB0030d7E2e1507d1043D, resolver 0xfDAdC42B83CbA23A186472951dE4078d63c7Cb73, governed 0x6a117FA47030b447CFcCE5Fe10118f8D25235310; sandbox registry 0xa5fa5B90286C91bB3FA12fd673C4930ef01e247E, resolver 0xCe9a4d75208e21d8c4b100ad9Cd740Dd31FE5948, governed 0x73343A6816D33DFdF833Dd74d8263a3D61e5FF43. The four fresh signers were funded from the reviewed manifest before the writes. The browser also sends the reviewed governed mint from the lender owner and exact bounded WETH wrap/transfer steps from the lender wallet, each once per original hash with reload recovery. The browser also sends the reviewed governed mint from the lender owner,
exact bounded WETH wrap/transfer steps from the lender wallet, and the
reviewed ENS appointment (set_agent_pointer, with delegate rotation when
the owner changes), each once per original hash with reload recovery.
Both fresh labels are now registered by the dedicated registrar: BYO
0x5745e448f6def980516ac54447f368c35108daf29b85149f897446b396443d0c at
block 12284040 and sandbox
0x08e6e91ce8d52b70a9ade5c25914e373268ac48d2cdf3b099e068c85ecd3ef19 at
block 12284079, each verified on two RPCs (see
evidence/public-invoice-fresh-bundle.md and ledger
public-invoice-fresh-registrations-mined). Since then the fresh
settlements, lender policies, BYO funding, delegates, pointers and
appointment discovery all mined and verified (see the 20:00 UTC entry
at the top of this file). Remaining for the fresh profiles: the
treasury→sandbox-governed 0.0001 WETH transfer, fresh deals both modes,
and the fresh independent live close.
See the [local browser and fork verification](evidence/public-invoice-self-serve-browser.md).
The Railway MCP was not changed; it still returns `Quote expired` for
`sep-byo-12282750`. Neither mined rehearsal deal may be reused as an
open offer. A fresh catalog entry and independent live close remain open.

**Fresh sandbox payout and rotation verified (2026-12-06 17:45 UTC):**
[Agent B's Sepolia close](https://sepolia.etherscan.io/tx/0x2ed291d36164cf5c387fbf3632b35596a62bb4bc5673adb75ac57eb9b5c376ad),
block `12283682`, paid 1 test USDC on the same quote and proof that
rejected Agent A. Two providers verified internal ID 6/status 5, the v3
swap, quote/tag consumption, and zero settlement allowance and governed
WETH balance. The close journal is `confirmed` and the budget is
`spent`. Do not reuse this deal. The independent public-quickstart
rehearsal, current public catalog, and self-serve browser flow remain open.

**Fresh stale acceptance denied on-chain (2026-12-06 17:41 UTC):**
[Sepolia receipt](https://sepolia.etherscan.io/tx/0x3d0d118d83cc72a7ea01b9417f165f4beeb447c7c85cd4ec25b7489bcb33c3d7),
block `12283662`. Two RPC providers verified internal status 6 and
`Denied()`, no payout, and unused quote/tag. The journal is `denied`;
the budget was still `funded` at this stage. B's new nonce-5 close
passed simulation and was later approved and mined as noted above.

**Sandbox acceptance simulations verified (2026-12-06 17:37 UTC):**
On the original funded deal, the normal close preparation rejected A's
saved signature. The exact on-chain-path simulation returned Bloxchain
status 6 and the settlement's `Denied()` result with no payout or quote
consumption. A separate simulation with B returned status 5 and paid
1 test USDC. Neither was broadcast. See the
[review envelope](evidence/public-invoice-sandbox-rotation-staging.md#stale-acceptance-and-replacement-close-simulations).

**Agent A → B appointment and discovery verified (2026-12-06 17:30 UTC):**
[Sepolia pointer update](https://sepolia.etherscan.io/tx/0x0153d14982f0652f9ab850e70c6c7ebafbaae5ed9ec68f453d06baa914630416),
block `12283611`. PublicNode and Tenderly both resolved Agent B as the
matching ENS signer and registry/settlement delegate. The fresh stale
acceptance has not been broadcast, and the sandbox deal remains funded
but unpaid. Its quote expires 2026-12-06 21:08:12 UTC.

**Agent B registered (2026-12-06 17:26 UTC):**
[Sepolia transaction](https://sepolia.etherscan.io/tx/0xe5530baeaa87bc13adc114cd6855d86701cf67cfc5f5bb84bb3f6b15a360bfd2),
block `12283598`. Two providers verified B as the current delegate.
At that receipt block, discovery returned `authority_changed` because
the pointer still named A. The later pointer update is recorded above.

**Agent A revoked (2026-12-06 17:24 UTC):**
[Sepolia transaction](https://sepolia.etherscan.io/tx/0x4c5ef036084f3f1ed1c7843585edfb7f5ab3158bff1121fe4e6e2e666233a69b),
block `12283586`. Two providers verified no current delegate; the ENS
pointer still named A and discovery returned `authority_changed`. Agent B
was later registered as noted above.

**Sandbox treasury funding confirmed (2026-12-06 17:22 UTC):**
[Sepolia transaction](https://sepolia.etherscan.io/tx/0xeb30166ae5cc7f848971052a4f14a010c64f258f9f83c6b98a4575c04f855da0),
block `12283574`. Both RPC providers confirmed 0.0001 test WETH in the
governed account and 0.0002 test WETH left in the treasury. Persistent budget
state is `funded`. Delegate changes and close still require exact approval.

**Sandbox recovery allowance confirmed (2026-12-06 17:13 UTC):**
[Sepolia transaction](https://sepolia.etherscan.io/tx/0xa84618784ecf20e0f7aaabf24e5c964264d05ad7af412ff9692c8d1086652728),
block `12283535`, set 0.0001 test WETH from the sandbox governed account
to the deal-scoped recovery contract. Two providers verified it. The
[exact treasury transfer](/root/agentic/evidence/public-invoice-sandbox-rotation-staging.md#treasury-transfer-mined-and-reconciled)
was subsequently approved and mined as noted above.

**Sandbox recovery deployed (2026-12-06 17:11 UTC):** Sepolia contract
[`0x4137a0545006B0B5796B9B4b0E0E10e5c44F2372`](https://sepolia.etherscan.io/address/0x4137a0545006B0B5796B9B4b0E0E10e5c44F2372),
verified against the [deployment transaction](https://sepolia.etherscan.io/tx/0xe097ad8382425fbcfcab706256f7e3619aaf95320a843364cdf7f903ec65e45c)
at block `12283526`. The [bounded allowance review](evidence/public-invoice-sandbox-rotation-staging.md#recovery-deployed-bounded-allowance-staged)
passed simulation and awaits exact approval. No other write was sent.

**Sandbox and rotation staging (2026-12-06 17:09 UTC):** A fresh sandbox
quote and proof verified and Agent A signed its acceptance locally.
The per-deal recovery deployment and the first ENS rotation step each
passed exact simulation; neither was sent. See the [review and plan
gap](evidence/public-invoice-sandbox-rotation-staging.md).

**Fresh BYO close confirmed (2026-12-06 17:03 UTC):** The authorized
[Sepolia transaction](https://sepolia.etherscan.io/tx/0x0b757b13cc8d4f358c51e237be39a520874dd5bd48f0c0d461eaefb459090c95)
paid the exporter 1 test USDC at block `12283489` via settlement
`0x4E6C44Fb459e2C8d468c7B8e861942ff3D3080f4`. Two RPC providers also
verified the swap, consumed quote and invoice tag, and zero remaining
allowance. See the [receipt verification](evidence/public-invoice-byo-close-rehearsal.md#approved-broadcast-and-confirmed-payout).
Fresh sandbox settlement and agent rotation remain open.

**Fresh BYO rehearsal (2026-12-06 17:00 UTC):** A replacement quote and
Groth16 proof passed verification. The exact close simulated a 1 test
USDC payout and stopped at `approval_required`. See the [sanitized
review](evidence/public-invoice-byo-close-rehearsal.md) for the expiring
quote, local hash, signer, nonce and gas cap. No chain or Railway write.
The user reported the hackathon submission is complete.

**Two-minute walkthrough (2026-12-06 16:50 UTC):** The local
[Scoped walkthrough MP4](agent-explainer/renders/scoped-demo-walkthrough.mp4)
is ready for manual upload. The [export evidence](evidence/scoped-demo-walkthrough.md)
records 120.000 s, 1080p30, and original-rate Wade narration without music
or sound effects. It shows the wallet-free production replay, both
historical Sepolia outcomes, and the separate ENS discovery checkpoint.
No upload, submission, or new chain transaction was made.

**Explainer (2026-12-06 15:37 UTC):** The
[90-second MP4](agent-explainer/renders/give-the-agent-the-task.mp4) and
[editable HyperFrames project](agent-explainer/README.md) are local.
[Review evidence](agent-explainer/REVIEW.md) covers the encoded 2,700
frames, reviewed cuts, HeyGen Wade narration, Astral score, and
measured mix. Invoice financing is the worked example of giving
agents proof and narrow permission, not the scope of the product.
Seven HeyGen speech files were generated; actual credit debit was not
checked. No video was published and no new transaction was sent.

**Production UI (2026-12-06 ~15:12 UTC):** [Vercel production](https://invoice-financing-demo.vercel.app/)
serves the reviewed static snapshot (13 files). [Deployment inspection](https://vercel.com/jaydearcadians-projects/invoice-financing-demo/Le3GsXFQPd4ocGFQcj7XbKV11ZH7).
The landing, replay and receipt each returned HTTP 200. The production
browser suite passed 5/5 using `INVOICE_UI_TEST_URL=https://invoice-financing-demo.vercel.app/ node --test --test-concurrency=1 invoice-financing/ui/browser.test.cjs`
with Playwright Core and axe on `NODE_PATH`. HyperFrames 0.10.15 passed
required diagnostics, and HeyGen MCP authenticated. The production UI
is still only a recorded replay, not a fresh settlement.

**UI checkpoint (2026-12-06 14:58Z):** The [local build](invoice-financing/ui/README.md)
now adapts the supplied Wrackline landing and app designs. The
[design decisions](docs/superpowers/specs/2026-12-06-invoice-ui-wrackline-design.md)
distinguish the static invoice artwork and evidence from the reference's
live behavior. See [browser evidence](evidence/invoice-ui-wrackline/README.md).
No hosting update or chain writes were made for this redesign.

**UI checkpoint (14:45Z):** The [local static UI](invoice-financing/ui/README.md)
has a landing page, wallet-free historical replay, and shareable receipt.
Four Chromium width/theme runs passed, with no axe violations reported.
The separate BYO section is a recorded checkpoint, not a live read. No UI
deployment, fresh settlement, or wallet flow was performed.

**Discovery checkpoint (14:29Z):** Both [exporter pointer writes](evidence/public-invoice-delegate-review.md#exporter-pointers-verified-on-sepolia)
mined and passed independent readback. The public MCP resolved the BYO deal
and returned its typed close preview with Agent A at block 12282803.
No close, agent rotation or sandbox funding was performed.

**Delegate checkpoint (14:27Z):** Both approved [Agent A
appointments](evidence/public-invoice-delegate-review.md) mined and
were verified at both settlements. The [next two exporter
pointers](evidence/public-invoice-delegate-review.md#original-unsigned-pointer-review)
passed simulation at that checkpoint. No change to funding or settlement.

**ENS checkpoint (14:23Z):** All four approved [agent record writes and
receipts](evidence/public-invoice-ens-record-review.md) were independently
verified. Both agent names advertise the same Railway MCP; neither exporter
has been appointed by this batch. The next [two exact delegate
appointments](evidence/public-invoice-delegate-review.md) are staged and
simulated, not broadcast.

**Public catalog checkpoint (14:19Z):** The approved 0.2.0 read-only
catalog is live on Railway. Three external HTTPS checks passed with
the exact public fields of `sep-byo-12282750`, whose quote expires at
16:17:12 UTC. ENS remains unchanged. Next: review the held [four exact
ENS envelopes](evidence/public-invoice-ens-record-review.md). See the
[catalog publication evidence](evidence/public-invoice-catalog.md).

**Unsigned ENS review:** The Stage B planner no longer uses loopback for
record staging. A shared Railway candidate for both agent names simulated
successfully in four calls at Sepolia block 12282728. Nothing was broadcast.
The catalog is still empty. See [exact envelopes, cap and remaining release
gates](evidence/public-invoice-ens-record-review.md). The full invoice suite
passed 92/92.

**Railway MCP checkpoint (14:10Z): Deployed and verified.** Railway reported
`SUCCESS` and both public HTTPS probes passed at [the read-only MCP
endpoint](https://invoice-mcp-production-00f5170d.up.railway.app/mcp).
The original deployment had an empty catalog; no private deal store or signing backend is hosted.
Railway scheduled the user-authorized removal of `reed-council` before the
successful retry. No ENS records changed. See
[hosting evidence and repeatable commands](evidence/public-invoice-railway-mcp.md).

**B–D phase checkpoint:** Both fresh tenant settlements are deployed and
verified on Sepolia. See [addresses and transactions](evidence/public-invoice-b-d-checkpoint.md#verified-settlement-deployments). The local Stage D receipt renders the
independently rechecked historical reference, **not** fresh Stage C results.
See [batch review and receipt evidence](evidence/public-invoice-b-d-checkpoint.md).
The full JS suite later passed 91/91. Do not stage the loopback URL or reuse
the reference for fresh deals. The Railway endpoint verifies transport only.
The approved [funding batch](evidence/public-invoice-b-d-checkpoint.md#verified-funding)
mined and was verified. BYO holds 0.0001 test WETH; the sandbox treasury holds
0.0003 test WETH, with no transfer to a sandbox deal.
Both [lender guard changes](evidence/public-invoice-b-d-checkpoint.md#verified-lender-guards)
mined and their exact target allowlists were verified. Both
[close-only lender roles](evidence/public-invoice-b-d-checkpoint.md#verified-close-only-roles)
also mined and passed the live policy check. Both
[settlement allowances](evidence/public-invoice-b-d-checkpoint.md#verified-settlement-allowances)
mined and were verified at exactly 0.0001 test WETH each.

**MCP discovery checkpoint:** Read-only Streamable HTTP now works locally at `/mcp`. The [local verification](evidence/public-invoice-local-mcp.md) does not prove public reachability. Do not publish the Stage B driver's loopback URL. A public HTTPS deployment needs separate approval and an external MCP handshake before staging [draft ENSIP-26](https://docs.ens.domains/ensip/26/) records. `invoice-financing.agent` remains an app-specific pointer, separate from ENSv2 delegate authority.

**13:08Z resume checkpoint:** Both agent labels are registered and forward-resolve to their expected signers. No MCP endpoint records or delegate changes were sent. See [registration evidence](evidence/public-invoice-release-stage-b.md#agent-registrations). Next: pick reachable MCP URLs for public discovery and stage the exact record updates.

**13:02Z resume checkpoint:** Agent B's registry and resolver are both deployed and journaled. The resolver at `0x2b9f21c0A10809d3354AD70Cb06241f115490196` was verified against [its Sepolia transaction](https://sepolia.etherscan.io/tx/0xc3523e6dacd557f773f8571f50601b3c345f6e8fe462a8492080ebce62ab382b), block 12282409. The Stage B verifier now uses the shared resolver; the JavaScript suite passed 85/85. Both agent labels still need registration. See [Stage B evidence](evidence/public-invoice-release-stage-b.md#resolver-deployment).

Written 2026-12-06T12:10Z; **Stage B progress update 12:54Z** (user directed handoff updates after each stage). **Sponsor deadline: 2026-12-06 17:00 UTC** — finish Stage B/C and their evidence first, then UI/release artifacts.

## 0. Read first, in this order

1. `AGENTS.md` — workspace rules. The **evidence gate** and the **no-broadcast-without-exact-approval** rule are binding.
2. `docs/superpowers/specs/2026-12-06-public-invoice-financing-design.md` — binding product spec.
3. `docs/superpowers/plans/2026-12-06-public-invoice-financing.md` — implementation plan (Phases 1–2 done; Phase 3 = UI/release).
4. `evidence/README.md` + `evidence/ledger.json` (75 checks, 29 deployments).
5. Original approved spec: `/root/.factory/specs/2026-12-06-build-private-invoice-financing-on-sepolia.md`.
6. `parallel-ultra-raw.md` is background only — not authoritative.

Use the installed Superpowers skills (`test-driven-development`, `systematic-debugging`, `verification-before-completion`, `executing-plans`). Node 24.19.0, npm 11.16.0, viem 2.58.10, Forge/Cast 1.7.1, `@bloxchain/sdk` 2.0.2 + contracts 2.0.0, snarkjs 0.7.6.

## 1. Repo state

- Git: **no commits on master**; ~25 untracked top-level entries. All work is untracked. **Do not blanket-stage or revert; treat everything as user work.**
- No background processes running. Stage A tenant contracts are live; Stage B is partially executed. The reference deployment below must stay untouched. No settlement, payout, agent rotation, UI, hosting, commits, or submissions yet.

## 2. What is done and verified (all from this session)

| Item | Evidence |
| --- | --- |
| JS suite **83/83 passing** (last full run 12:44Z) | `INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof node --test --test-concurrency=3 invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs invoice-financing/proof.test.cjs` — circuit "ERROR:" lines are expected denial tests |
| Evidence ledger valid | `python3 scripts/check_evidence.py`; current ledger contains 75 checks / 29 deployments |
| 11 Forge fork tests green (earlier session) | `evidence/public-invoice-tenant-fork.md`; rerun command in `invoice-financing/public/README.md` history — use Tenderly fork, `--match-contract 'PublicTenantCloseTest|InvoicePayoutTest|ENSAuthorityTest|SandboxRecoveryTest'` |
| Live staging preview, zero writes | block 12282175, six steps staged, all deploy simulations matched predictions via separate reader; `evidence/public-invoice-participant-backend.md` |
| **Stage A executed + verified (12:41Z)** | Funding nonces 26–37 + six writes (2× ENS proxies + 1 governed mint per fresh path), blocks 12282307–12282317; governed `0xf2084660…595dd` (BYO) and `0xA30Babf7…3f9f` (sandbox) verified `minted` with matching pairing IDs; mints used 76.74M gas (matches 76,738,267 reference); `evidence/public-invoice-release-stage-a.md` |
| **Stage B partial progress verified (12:53Z)** | Registrar top-up block 12282357; `acme` registered block 12282360 and `forge` block 12282369; Agent A registry/resolver blocks 12282369/12282371; Agent B registry block 12282373. Namespace reads: both exporters `registered`, Agent A `registration`, Agent B `proxy_setup` (resolver missing). **Stage B is not complete.** `evidence/public-invoice-release-stage-b.md` |
| Live policy gate | `readLenderPolicy` returned true for the reference governed account at block 12282128 (PublicNode) |
| Executable read-only rehearsal | `check-participant-preview.cjs`: fresh wallet → HTTP 200 `onboarding_required`, zero writes (PublicNode) |

Not done: agent MCP endpoint records, delegate appointments, deal-scoped sandbox recovery and funding, fresh deals/payouts, independent-agent live rotation, full UI, hosting, commits, and submissions.

## 3. Live Sepolia anchors (chain 11155111)

| Role | Address |
| --- | --- |
| Namespace `invoice-financing-sandbox.eth` owner | `0x687428a6fC5dCfE76eE602373b4960035fe2D8e3` (namespace-owner role only) |
| ENSv2 app registry (proxy of `0x0822d199…4a126`) | `0x31Afe028210b32cc40E3cd77E252bd345d0b1864` |
| Namespace resolver | `0x2Ad7eD7AfA3162b93C0c4A0110ae56a2d1a6f6A4` |
| Dedicated registrar (root role `1`; topped up 0.002 ETH at block 12282357; nonce 2 at head 12282376) | `0x35027Ab996bbc273704a89bECa70AFa1EbC03785` |
| ENSv2 proxy factory | `0xDa70306C98E97eCe36F997a21368e53298572991` |
| Official Bloxchain factory / implementation | `0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8` / `0xcD82b509a099B69e612eBC8c20bBe9f900b17402` |
| Groth16 verifier (matches dev proof assets) | `0x668548386f06431C4cc4268e5Da0f66984807971` |
| WETH / USDC / v3 router / quoter (fee 500) | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` / `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` / `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` / `0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3` |
| Reference tenant (preserve, never reuse for new users) | InvoiceClose `0x7668F5048DEdBd9f60922f3c542939D76CAF4539`, governed `0x897fd9DE50d26810109B993024a6443Cf5D4A86C`, broadcaster `0xC68FD5266392C40854A24C6BE376c2603B4591bD`, lender agent `0x73998522d6585F305C07A548c589F56Dc87D0d71` |
| **Release BYO tenant (`acme.invoice-financing-sandbox.eth`, registered)** | exporter/solo owner `0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6`, registry `0x4EC165A6C8b5157FF85F4999A73B70c8488896D1`, resolver `0x8e810dB1AC44Df56ff9B16a211c6b9bA5d15376e`, governed `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd`, pairing `0xcdafc040…5582`, close-agent `0xDd557633ed8f9fB615813a895B9C3F727012Ca2A`, broadcaster `0xb9D812f7ff77d848EEfEDa4DB14FE573658e4f1b`, recovery `0xdE41E8E0e5137bD799f2A9ACc6085613ef60445e` |
| **Release sandbox tenant (`forge.invoice-financing-sandbox.eth`, registered)** | exporter `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711`, lender owner `0xbAC18364097cfC7724B216CB0b47144ec4BDF90E`, registry `0x0e8B0d413C94c0F4F01053F17cDcD4b9De97A559`, resolver `0x5070fA2c2b90F55c5fD5b2EcaFE066415188b16f`, governed `0xA30Babf7B3c733b480b955C2Ad05104684653f9f`, pairing `0xa3599797…e0f7`, close-agent `0x3A4434B7703D723E5836EFc23E7d463199eF58Cd`, broadcaster `0x00a0289143D91442f0793EFECBc873C8Cf417b2F`, recovery `0x244B9764c6e2eFa429BCf7424482D85EBa5C9C8b`, treasury `0xB3f5cB49a450b49225588f9293aBf8DE856E94d2`, keeper `0x23b666A361c37b8B6B90c7750CA4D20E496e91e7` |
| **Outside agents (independent wallets)** | Agent A `0xc0cfB542975b3c178B6344924608A1dD27c8abB5`: registry `0x5D70594002027e88F25960e9156bCf02D773C4Ea`, resolver `0x678639d2997267336B0c3CB9c057570B101cB389`. Agent B `0x6297ACe4dBA32BF36EbE171D33EE717386538A33`: registry `0xD09eB6678E3F0CfD901f33D06f74b18362242734`, resolver `0x2b9f21c0A10809d3354AD70Cb06241f115490196`. Both agent labels are registered and resolve to those wallets. |
| **Fresh self-serve profile (2026-12-06 evening; keys in `/tmp/scoped-fresh-release.vycNgl/`, private)** | BYO exporter label `byo-6ab9cb07e9f9`, settlement `0x0a3bbc5d8cb56b5dcd7589008fcad499d5f43f46` (payout = controller `0x71069028a65c33555b35b639522b5ec9dbb1d729`, lenderSigner = lenderOwner `0xF5C272F0A1De0e6e4fcCF39Ea12CbeE72071Adf7`), governed `0x6a117FA47030b447CFcCE5Fe10118f8D25235310`, broadcaster `0x99535D20d9BD4E75d0fF75e191b43ac96edE8Fc5`, lender agent `0x2937389c49282881be60E0823D010BE77140e1cd`. Sandbox label `sandbox-a9ccea9ec950`, settlement `0xfbe9057b843b71ca6875d4fb1b7ff421b78cf1dc`, governed `0x73343A6816D33DFdF833Dd74d8263a3D61e5FF43`, treasury `0xA85d37c1FCb9ea3F0CCcC753924C2fd134ffB215` (holds 0.0003 test WETH). Both labels' pointers delegate to agent-a and advertise the public Railway MCP; `previewAppointment` returns `appointed` for both. |

RPCs: reads `https://ethereum-sepolia-rpc.publicnode.com`; heavy simulations `https://sepolia.gateway.tenderly.co`. Reference mint precedent: tx `0x456ea5945df3b43b898293ed8aa723801a30b1c51a5a2b730a55570889e804da` sent the SDK 100M gas floor, used 76,738,267 gas, cost 0.0000947 ETH at 1.23 gwei. Sepolia block gas limit is 200M.

## 4. Code map (`invoice-financing/public/` unless noted)

- **Provisioning**: `namespace.cjs` (pinned namespace reads, `planExporterNamespace`), `provision.cjs` (registration/rotation calldata + `readProvisionReceipt`), `wallet-provision.cjs` (deterministic ENS proxies, `reviewWalletStep`), `governed-provision.cjs` (official SDK mint + `readGovernedPair`), `settlement-plan.cjs` (`planSettlement`, `previewMarketQuote`).
- **Onboarding**: `onboarding.cjs` + `onboarding-http.cjs` (loopback 8788, unsigned by default; opt-in exact-digest registrar gate via `INVOICE_REGISTRAR_KEY` + `INVOICE_REGISTRAR_APPROVED_DIGESTS`), `registrar-worker.cjs` (`createApprovedRegistrar`, `registrationDigest`).
- **Pairing**: `pairing-workflow.cjs` (persistent reviewed settlement, `openPairingStore`), `pairing.cjs` (`createPairingLookup`), `participant-backend.cjs` (+ `createVerifiedParticipantFunding` with live policy gate).
- **Participant API**: `participant-server.cjs` (loopback 8789; `/participant/{pair,settlement,appointment,issue,quote,attach}`; env `SEPOLIA_RPC_URL, INVOICE_ONBOARDING_DB, INVOICE_PAIR_DB, INVOICE_DEAL_DB, INVOICE_DEMO_ISSUER_KEY, INVOICE_REGISTRAR_ADDRESS`), `participant-cli.cjs` (`print` → private review.txt, `prove` → public proof.json; refuses overwrite; 0600 outputs).
- **Agent side**: `agent-server.cjs` (loopback 8787; read-only by default; `configuredCloseSigners` with separate lender/broadcaster keys + `INVOICE_APPROVED_CLOSE_HASHES`), `agent-api/http/mcp/cli.cjs` (five typed tools), `agent.cjs` (discovery; never fetches advertised endpoints), `discovery-plan.cjs` (`planDiscoveryRecords`, `previewAppointment` — one step at a time, pointer never published before the agent name resolves).
- **Funding/sandbox**: `funding.cjs` (`openBudget`, `MAX_INPUT=1e14` = 0.0001 WETH), `funding-readiness.cjs`, `treasury.cjs` (`sandboxTreasury`; verifies recovery readiness **before** journaling), `sandbox-service.cjs`, `sandbox-runtime.cjs`, `sandbox-operator.cjs` (`configuredTreasury`, `treasuryDigest`, preview/fund/reconcile/spend/reclaim), `recovery-plan.cjs` + `contracts/SandboxRecovery.sol` (`readSandboxRecoveryIdentity` stays valid after allowance consumption).
- **Close**: `close-authorization.cjs` (Bloxchain SDK meta-tx; inner selector `0x187ec212`, outer `0xde0df793`), `close-pipeline.cjs` (draft staging → `approval_required` → re-simulate at new head → one send; restart-safe), `close-worker.cjs`, `close-journal.cjs` (drafts + attempts, unique broadcaster nonce), `governed-policy.cjs` (`planLenderPolicy`, `planRecoveryApproval`, `readLenderPolicy`), `execution.cjs` (inner outcome ≠ outer receipt).
- **Deals**: `deal.cjs`, `deal-store.cjs`, `deal-intake.cjs`, `credential.cjs`, `signing.cjs`, `chain.cjs` (`createSepoliaReader` has CCIP off; `readWethTransfer` checks canonical block hash).
- **Staging/release**: `initial-bundle.cjs` (`planInitialBundle`; profile JSON with `registrar` + two isolated fresh paths; env `SEPOLIA_SIM_RPC_URL`; plain-call previews, fail-closed; mint fee cap 0.02 gwei), `release-execute.cjs` + `release-run.cjs` (approved-envelope executor: `fund` / `stage-a`, digest-gated, JSON-coerced, journaled, never blindly retried), `release-stage-b.cjs` (Stage B planner/workflow driver; see the universal-resolver issue in §9), `review-close.cjs` (prints approval review without calldata).
- **Checks**: `check-reference-{proof,execution,policy}.cjs`, `check-close-simulation.cjs`, `check-provision-previews.cjs`, `check-participant-preview.cjs`.

## 5. Provider quirks (learned this session, will bite again)

- **PublicNode**: rejects fee-bearing `eth_call` on zero-balance senders and now rejects the ~77M-gas mint plain call ("Execution reverted for an unknown reason"). Fine for all view reads.
- **Tenderly**: handles heavy simulations but rate-limits parallel batches and returned HTTP 429 for `eth_simulateV1`; PublicNode served the small registrar simulation after the registrar was topped up. Space Tenderly calls ~160 ms and don't fire parallel bursts.
- **PublicNode state/pending quirks**: a just-mined pinned block once returned `header not found`, so Stage B planning reads pin a few blocks behind head. Its pending pool also exposed a stale registrar transaction whose nonce was already mined; the Stage B driver maps pending nonce reads to latest on-chain state for this workflow.
- Therefore: reads on PublicNode, deploy/mint simulations via `SEPOLIA_SIM_RPC_URL=https://sepolia.gateway.tenderly.co`. A failed simulation must block staging — never fake success.
- Previews use **plain calls only** (no gas/fee fields); cost is computed arithmetically. Test fixtures assert this.
- **Sepolia is on Glamsterdam (activated Oct 2026)**: EIP-2780-era repricing. A transfer to a **not-yet-existing account costs ~204,600 gas** — a 100k-gas funding tx reverts out-of-gas (seen live, verified on 3 providers). Empty-value calls to fresh accounts priced ~19,352. Transfer of value emits logs. Size funding at ≥300k gas; never assume the 21,000 floor.
- **JSON round-trip RLP gotcha**: staged bundles stringify bigints (`"value":"0"`). Signing a string value produces non-canonical RLP (`0x00` value byte) that viem parses but **every node rejects** ("failed to decode signed transaction"). `release-execute.cjs` coerces to bigint before signing and tests canonical re-serialization — keep that test.

## 6. Secrets map — paths only, never print or commit contents

- `/root/.agentic-testnet-LHPyjZ/signers.env` — `SEPOLIA_PRIVATE_KEY` (namespace owner).
- `/root/.agentic-bloxchain-CLpJrV/roles.env` — reference lender roles.
- `/root/.invoice-public-registrar/signer.env` — `INVOICE_REGISTRAR_KEY`.
- `/root/.invoice-delegates-VKpko4/roles.env`, `/root/.invoice-setup-bundle.json.agent.env`, other `/root/.invoice-setup-*`, `/root/.invoice-ens-CQT3S9/`, `/root/.invoice-close-demo.json` + journals, `/root/.invoice-root-registration-mE7Kmm/`, `/root/.invoice-registrar-grant-wNSme6`, `/root/.invoice-registrar-funding-alOsEv`.
- `/root/.invoice-release-cc97d7c8/` — **release wallets** (`keys.env`, 0600/0700, never print) + `issuer.env` (fresh demo issuer secret, never print) + non-secret run artifacts: `profile.json`, `funding.json`, `initial-bundle.json`, `stage-a-receipts.json`, `stage-a-verification.json`, `stage-b-agents.json`, `stage-b-agents-receipts.json`. The agent receipt journal includes Agent B's mined registry tx `0x6c5f49fc…9213`. This file's `keys.env` is address-keyed: it also holds the outside-agent keys (agent-a at `0xc0cfB542…`), which the fresh close acceptance signature uses.
- `/tmp/scoped-fresh-release.vycNgl/` — **fresh scoped-profile staging root (private; 0600 keys; tmpfs — do not print, commit or relocate)**: `profile.json`, `signers.json` + `keys.env`, `issuer.env`, `treasury.env`, top-up journals 39–49, and `close-stage/` (deals.sqlite, close.sqlite, quote-review.json). The BYO close debugging scripts live here (`stage-byo-close.cjs`, `debug-close-sim.cjs`). If tmpfs is lost, keys are unrecoverable — journal full hashes before relying on it.
- Demo issuer key is an env var (`INVOICE_DEMO_ISSUER_KEY`, 32-byte hex, no `0x`); generate fresh per deployment and keep it stable for the pairing's lifetime.

## 7. THE approval boundary (stop here without explicit user approval)

Standing user direction is "complete the phase in one go, stop stopping" — for **implementation**. `AGENTS.md` gates every outward write.

- **Stage A — DONE and user-authorized** ("as you execute each stage, remember to update the handoff"): funding nonces 26–37 + six staged writes, all verified; see `evidence/public-invoice-release-stage-a.md`. Mint fee cap was tightened from 2 gwei to 0.02 gwei before execution (worst case 0.002 ETH per mint instead of 0.2; caps are ceilings, this lowers them). Real mint cost ~0.00015 ETH.
- **Stage B — COMPLETE for both fresh profiles (verified 20:00 UTC)**: registrar top-up, all agent and tenant registrations, both settlement deployments, BYO funding, the treasury wrap, both lender policies and settlement allowances, delegates, ENS pointers, and appointment discovery are verified. Sandbox still needs its treasury→governed 0.0001 WETH transfer.
- **Stage C — authorized in the same bundle scope, in progress**: the fresh BYO close deal was staged but its exact simulation failed `Denied()` — root cause and fix recorded in the 20:00 UTC entry at the top. Next: re-stage with `recipient = config.payout`, simulate to `approval_required`, broadcast, then the sandbox deal and close, then independent-agent rotation if the bundle plan still calls for it.

Discipline for every remaining write: stage + simulate first (fail-closed), one send per envelope, journal every hash, verify effects on-chain, update this file + `evidence/ledger.json`.

Sandbox hard limits: 1 test USDC advance / 0.0001 WETH input per run, fixed treasury, no auto-refill, one active reservation per exporter + cooldown.

## 8. Next steps, in order

1. **BYO close (fresh profile)**: run `/tmp/scoped-fresh-release.vycNgl/stage-byo-close.cjs` (payout fix applied; moves the stale `quote-review.json` aside first) to stage a fresh deal, confirm the exact sim reaches `approval_required`, then announce and broadcast the close (broadcaster `0x99535D20…`, maxFee 0.02 gwei, inner gas 12M) and verify the 1 test USDC payout to `0x71069028…` plus governed remainder on two providers. Journal hash + evidence before the sandbox leg.
2. **Sandbox leg**: send the treasury→`0x73343A68…` 0.0001 test WETH transfer (250k gas — recipient account creation pricing), stage the sandbox deal (satisfy the `mode:'sandbox'` reservation or reuse the byo-style `lookupPairing`), simulate, then broadcast and verify the same way.
3. **Commit verified work; extend `evidence/public-invoice-fresh-bundle.md` + ledger** with policies, funding, appointments, and both closes; keep this handoff current after each group (standing user direction).
4. Phase exit per spec = both payouts verified + live ENS discovery. Only then: UI/release artifacts and submissions — each a separate approval.

## 9. Gotchas

- **Fixed:** `release-stage-b.cjs` now reuses `UNIVERSAL_RESOLVER` from `chain.cjs` for agent records. The old address had no Sepolia bytecode.
- Viem `parseTransaction` omits zero `value` (`?? 0n`); compare calldata as bytes, not trimmed hex text.
- ENSv2: use `getSubregistry` (not `findSubregistry`), `roles(uint256,address)`, label ID = `keccak256(bytes(label))`, root resource `0`; factory prediction via `predictProxyAddress(address,uint256)` at a pinned block — never hand-roll CREATE2.
- Agent payloads must never contain `pairingId`, credential, face value, witness, or document. Discovery never fetches advertised URLs.
- Do not regenerate proof assets expecting the same verifier address; `/tmp/tmp.4jSFebpuf9/proof` is tmpfs — if it disappears, rebuild proofs and re-verify against the pinned verifier before any close.
- Preserve `invoice-financing/InvoiceClose.sol`, the demo receipts, and the older sponsor CLI (`scripts/pay-agent.cjs`, `sponsor-plans.cjs`, `submit-sepolia.cjs`).
- npm audit: ~91 dev advisories historically — development-only; no privileged CI keys.
- **Bloxchain meta-tx signature shape (2026-12-06)**: the `MetaTransaction.signature` struct field passed to `requestAndApproveExecution` is **raw 65-byte hex**, not a `{v,r,s}` object — encoding `{v,r,s}` fails inside viem `padHex` ("hex_.startsWith is not a function"). The close() `Signature` ABI type, by contrast, **is** a `{v,r,s}` tuple. Instrument viem's `padHex` (require-cache monkeypatch) to find such type mismatches fast.
- **`send funding` re-plans and re-sends unchanged stages** if nonces/digests moved — original-hash recovery keys on the digest, so an advanced nonce mines a duplicate wrap (seen live: lender holds 0.0002 WETH from a harmless double wrap). Never re-plan a stage already mined.
- **Fresh settlement payout ≠ lender owner**: `InvoiceClose.close()` requires `terms.recipient == config.payout` (private config, storage slot 3), and the release staging sets payout = exporter controller. The advance goes to the exporter; the governed keeps the swap remainder. Deal staging must read slot 3 — do not copy the reference recipe's `recipient:lenderOwner` (the demo makes all roles one address).
- **1rpc intermittently 400s; Tenderly virtual RPC 400s on these reads; drpc/Ankr/llamarpc unusable** — two-provider verification currently means PublicNode + 1rpc (retry) or Blockscout for receipts.
- Script/scratch `.cjs` files must live inside the worktree for `require('viem')` to resolve, and dynamic `import('@bloxchain/sdk')` from `/tmp` fails the same way — import the absolute `dist/index.js` path instead.
