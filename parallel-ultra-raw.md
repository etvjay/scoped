# ETHGlobal Agentic Markets: Evidence-First Engineering and Prize Guide

## Executive Summary

- **Prize Completeness Is Not Established**: The official prize page and event home are the authoritative starting points, but the available evidence does not substantiate a complete sponsor roster, award amounts, or general and continuity-track rules. -> **Do not treat this report as a certified complete prize register.**
- **The Requested Cutoff Remains Unverified**: No sufficiently dated official evidence establishes registration, submissions, judging, or follow-on-program status on **2026-12-06**. -> **Confirm the deadline, timezone, and program identity before committing engineering effort.**
- **All 27 Seeds Are Accounted For**: The coverage appendix distinguishes implementation resources, specifications, package sources, service endpoints, and overlapping navigation pages. Direct inspection is not independently established for every seed. -> **Use the appendix as a verification checklist, not an availability certificate.**
- **Four Resource Families Are Evident, Not a Complete Sponsor List**: The seeds cover Hedera, ENS, Tachi, and Uniswap; their presence does not, by itself, prove official sponsorship or a particular award. -> **Keep engineering applicability separate from prize eligibility.**
- **ENS Deployment and Specification Status Must Stay Separate**: Available findings report ENSv2 deployments ahead of mainnet activation, continued ENSv1 mainnet registration/resolution, and an ENSv2 Sepolia environment. These findings lack a dated deployment manifest here. -> **Resolve the active deployment before writing transactions, and do not infer implementation from an ENSIP number.** See the ENSv2 overview.
- **All 11 Requested Uniswap Skills Are Covered**: Skills, local SDKs, deployed contracts, and the hosted Trading API are different integration layers. -> **Select the execution layer first; do not mistake a skill description for a running service or supported contract deployment.** See Uniswap skills, SDKs, and Trading API.
- **Payment Standards Do Not Imply Interoperability**: An HTTP payment challenge, an HBAR transfer, an x402 facilitator, and an MPP integration are not interchangeable merely because they involve machine payments. -> **Verify the wire protocol, network, asset, authorization, and settlement receipt independently.** See x402 and MPP.
- **Versions Are Observations, Not “Latest” Claims**: The version observations below are useful reproducibility leads, but their publication dates, compatibility, and availability on the requested cutoff are not fully established. -> **Pin a mutually compatible dependency set and retain the lockfile and commit identifiers.**

## 1. What Is—and Is Not—Verified About the Event

**This is a partial, source-linked engineering inventory.** The largest unresolved issue is the event itself: I cannot responsibly invent missing prize titles, amounts, award counts, deadlines, sponsor identities, or submission requirements.

A link below identifies an authoritative source or verification target. Its inclusion does **not** certify that its content was available, unchanged, or directly inspected on **2026-12-06**.

### 1.1 Event facts requiring official confirmation

| Required fact | Finding supported by the available evidence | Authoritative verification target |
|---|---|---|
| Original hackathon dates | Not established | Event home |
| Event timezone | Not established; do not assume UTC or browser-local time | Event home and linked schedule |
| Registration deadline | Not established | Event home |
| Project-submission deadline | Not established | Event home |
| Current status on **2026-12-06** | Not established: open, closed, judging, completed, and archived remain unverified | Event home |
| Age, residence, jurisdiction, sanctions, and entity eligibility | Not established | Rules and terms linked by the official event |
| Team size and individual-participation rules | Not established | Official event rules and FAQ |
| Existing-work and open-source requirements | Not established | Official rules and submission guide |
| Multiple-prize eligibility | Not established | Prize page and official rules |
| Judging criteria and finalist obligations | Not established | Prize descriptions, judging guidance, and finalist communications |
| Live submission form | No verified form URL is available; the event home is **not** itself evidence of a live submission form | Submission control linked from the event home |
| Workshop titles, recordings, starter kits, and official examples | No event-specific recording or example inventory is substantiated here | Resources linked from the event home and individual prize descriptions |

**Implication:** A technically successful demo is not necessarily eligible. Obtain the event rules and exact prize wording before deciding which integrations are mandatory.

### 1.2 Auditable prize ledger: unresolved rather than invented

| Award class | Complete official titles and sponsors | Amounts and number of awards | Exact qualification, required networks, mandatory/optional components | Submission evidence, judging, and deadline |
|---|---|---|---|---|
| Original hackathon sponsor prizes | **Not established** | **Not established** | **Not established** | **Not established** |
| General, overall, or finalist prizes, if listed | **Not established** | **Not established** | **Not established** | **Not established** |
| Continuity or follow-on awards, if listed | **Not established** | **Not established** | **Not established** | **Not established** |

The canonical source for resolving this ledger is the official prize page, supplemented by the rules and submission guide linked from the event home. **No complete-prize-total or sponsor-count claim is justified by the evidence available here.**

The seeds establish **resource families**, not a complete official award roster:

| Resource family in the seeds | What can be inventoried | What must not be inferred |
|---|---|---|
| Hedera, HBAR, Blocky402 | Native/EVM tooling, agent tooling, scaffolding, and a payment-service lead | An official award title, payout, supported payment scheme, or required network |
| ENS | Four specification links, ENSv2 guidance, CLI and AI-building resources | That any particular ENSIP is required, finalized, or implemented |
| Tachi | EVM documentation, Signet MCP endpoint, package organization, vault endpoint | An Ethereum-compatible signing flow, supported token list, live production deployment, or prize |
| Uniswap | Skills, SDKs, Trading API, repositories, and package sources | That every skill or chain qualifies for the event |

**Original versus follow-on programs:** Do not transfer dates, eligibility, prize amounts, or submission links between them. A continuity program requires its own official identification, application period, deliverables, selection process, and payout conditions.

## 2. A Reusable Submission Evidence Pack

The following is an **engineering recommendation**, not recovered official submission wording.

| Artifact | What it should prove | Common failure |
|---|---|---|
| Repository URL and immutable commit | The exact code being judged | A mutable default branch no longer matches the demo |
| Lockfile and runtime versions | A reproducible dependency graph | Unpinned “latest” installs |
| README with setup and architecture | How to run the project and where each sponsor component is used | Naming an SDK without showing its role |
| Configuration example with placeholders | Required networks, contracts, services, and authentication categories | Publishing credentials or omitting a required service |
| Working demo or recording | The actual user journey and resulting state | A mock interface presented as a completed integration |
| Transaction and receipt manifest | Correct network, recipient, asset, amount, and successful execution | A hash without decoded settlement evidence |
| Test report | Happy path, rejection, timeout, stale state, and duplicate-request behavior | Only a single successful manual run |
| Integration map | Which artifact supports which claimed prize qualification | Assuming one integration automatically satisfies multiple prizes |
| Limitations statement | What is mocked, unsupported, untested, or manually approved | Implying production readiness |
| Official submission confirmation | Submission to the correct program before its deadline | A deployed project that was never submitted |

Keep public evidence sufficient to reproduce the result without exposing private keys, API credentials, session tokens, or sensitive user data. Do not assume a particular video length, license, repository visibility, or hosting provider is mandatory until the official guide says so.

## 3. Hedera: Separate Native HBAR, EVM, Agents, and Payments

### 3.1 Select the transaction model before selecting the template

Hedera provides native network APIs and an EVM-facing JSON-RPC interface. Those interfaces have different account, transaction, signing, and receipt considerations; an EVM example is not automatically a native-HBAR example. Start with the Hedera documentation, network documentation, and JSON-RPC relay documentation.

| Flow | Appropriate building blocks | Authentication/signing | Evidence to retain |
|---|---|---|---|
| Native HBAR transfer | Hedera SDK, native account IDs, native transfer transaction | Authorized Hedera account signer; application-specific key handling | Transaction ID, successful receipt, consensus/mirror evidence, payer/payee and amount |
| Hedera EVM contract interaction | JSON-RPC, EVM wallet, contract ABI and deployment | EVM transaction signing; provider authentication if required | EVM chain ID, contract address, transaction hash, receipt and relevant logs |
| HTS/native-token interaction | Native token APIs or documented EVM token-service integration | Depends on selected interface and token permissions | Token ID/address mapping, association requirements, balances and receipt |
| Agent-mediated action | Hedera Agent Kit plus a supported agent framework | Model-provider credentials and network signer, as actually required by the example | Tool inputs, policy decision, approval if applicable, transaction and outcome |
| HTTP-paid service | Blocky402 plus its documented client/server/facilitator interfaces | **Not established here** | Payment challenge, authorization, verification, settlement and delivered response |

**Important distinction:** Native HBAR is not an ERC-20 token. Do not apply an ERC-20 approval flow to native HBAR, or assume a wrapped-HBAR deployment without an authoritative address and network reference.

### 3.2 Hedera network references

These are network identifiers and public infrastructure references, **not verified event requirements or uptime guarantees**. Confirm them against the official network documentation.

| Network | EVM chain ID | Public JSON-RPC reference | Explorer | Funding |
|---|---:|---|---|---|
| Hedera mainnet | **295** | Mainnet Hashio | HashScan mainnet | Real HBAR; no test-faucet assumption |
| Hedera testnet | **296** | Testnet Hashio | HashScan testnet | Hedera developer portal faucet |
| Hedera previewnet | **297** | Previewnet Hashio | HashScan previewnet | Confirm current availability and account provisioning in official documentation |
| Local environment | Configuration-dependent | Local endpoint from the selected environment | Local tooling | Simulated/local funds |

For native transaction evidence, the public testnet Mirror Node REST API and mainnet Mirror Node REST API are useful references. A local execution does not substitute for a transaction on a prize-required public network.

### 3.3 Resource selection and setup

| Resource | Best engineering use | Setup and version discipline | Limitation |
|---|---|---|---|
| Hedera code snippets | Small, focused examples to adapt and test | Clone the repository; select a language/example; use that example’s documented runtime and dependency file | A snippet is not a complete secured application |
| Code-repository directory | Find official examples and adjacent repositories | Follow links to the actual repository and record its commit | Directory entries are not compatibility guarantees |
| Scaffold HBAR | Application scaffolding | Use the initializer and package manager documented on the official page; the exact command is not established here | Do not assume Scaffold-ETH commands, plugins, or network defaults apply unchanged |
| Hedera Agent Kit | Agent tools that invoke supported Hedera operations | Clone the repository; inspect its manifest, examples, releases, and lockfile before installation | Available tools and framework adapters are version-specific |
| Hedera skills | Development assistance and agent-facing integration guidance | Pin a reviewed commit; inspect each skill’s actual files | Guidance is not a transaction-policy or custody boundary |
| Hedera Local Node | Local development and repeatable tests | Follow the repository’s environment and container requirements | Local behavior and deployed services may differ from public networks |

The retained version observations are **Agent Kit 4.1.1** and **Scaffold HBAR 1.1.1**. Their precise release dates, package mapping, and compatibility with a chosen example must be confirmed; they are not certified “latest” versions.

For the known repositories, ordinary setup begins with a repository clone—for example, `git clone https://github.com/hashgraph/hedera-agent-kit-js.git`. Run `npm ci` only where the selected project actually supplies a compatible npm lockfile; otherwise follow its declared package manager and frozen-lockfile procedure.

### 3.4 Blocky402 needs payment-path evidence, not just an HTTP response

The Blocky402 seed is relevant, but the available evidence does **not** establish its supported assets, networks, packages, authentication, facilitator API, x402 version, or MPP support.

A valid engineering demonstration should distinguish these roles:

| Role | Required demonstration | Evidence still missing for Blocky402 |
|---|---|---|
| Client | Receives a challenge, checks price/network/asset/payee, obtains authorization, and retries appropriately | Canonical SDK, exact challenge format, signing method and supported schemes |
| Server | Protects a real resource and releases it only after the required payment condition | Middleware/API, configuration and failure semantics |
| Facilitator | Verifies and, where the protocol requires, submits settlement | Operator identity, endpoints, supported assets/networks and fee model |
| Settlement observer | Confirms successful on-network payment matching the request | Receipt format, finality expectations and reconciliation procedure |

**Minimum Hedera build path:** Demonstrate one real, bounded action—such as a testnet HBAR payment—with its receipt and decoded result. For a paid API variant, add the complete client → challenge → authorization → verification → settlement → response trace. Whether either path qualifies for a prize remains dependent on the unrecovered official wording.

**Failure cases to test:** insufficient balance, wrong network, wrong recipient, expired authorization, duplicate request, unsuccessful settlement, and delayed receipt visibility. Never treat “verification succeeded” as equivalent to “settlement completed” unless the specific protocol defines it that way.

## 4. ENS: Verify the Four ENSIPs Before Implementing Them

### 4.1 The four requested ENSIP definitions are unresolved

I cannot substantiate the standardized titles, normative requirements, status, or implementation coverage of these four proposals from the evidence available here. Assigning them meanings based on their numbers would be unreliable.

| Requested specification | Canonical text | Verified definition/status in this report | Required follow-up |
|---|---|---|---|
| ENSIP-25 | ENSIP-25 | **Not established** | Record the actual title, status, normative requirements, dependencies and implementations |
| ENSIP-26 | ENSIP-26 | **Not established** | Determine whether referenced interfaces are deployed and supported by the selected client |
| ENSIP-28 | ENSIP-28 | **Not established** | Separate proposal text, reference implementation and production availability |
| ENSIP-31 | ENSIP-31 | **Not established** | Verify current status and whether the event requires any particular behavior |

These are specification-review leads, **not verified feature requirements**. The mere existence of an ENSIP page does not prove that a wallet, resolver, CLI, SDK, or network implements it.

### 4.2 ENSv2 deployment is not the same as mainnet activation

Available findings report the following distinction, but do not provide the dated deployment manifest needed to certify it on **2026-12-06**:

| Environment or component | Reported finding | Safe engineering treatment |
|---|---|---|
| ENS mainnet contracts | ENSv2 contracts deployed ahead of launch | Deployment alone does not establish active registration or resolution routing |
| Mainnet registration/resolution | Still ENSv1 in the reported observation | Resolve the active controller and resolver from current official deployment references |
| Sepolia | ENSv2 active through the Universal Resolver and associated applications | Use only the documented test environment and matching SDK/application versions |
| ENS CLI | Preview tooling requiring commit pinning | Record the exact commit; the retained evidence does not supply it |
| ENSjs | Version observation **4.2.0** | Verify the package release and its support for the selected deployment |

Use the ENSv2 overview, deployment references, ENS CLI repository, and ENSjs package.

### 4.3 Minimum name-aware application path

A practical low-risk starting point is a **read-only, name-aware interface**, followed by explicit, separately authorized writes only if needed.

| Component | Implementation requirement | Validation artifact |
|---|---|---|
| Name input | Normalize and validate names using the appropriate implementation; see ENSIP-15 | Valid, invalid and normalization test cases |
| Forward resolution | Resolve the intended address/record for the correct network and record type | Input name, network, resolver path and resolved result |
| Reverse display | Do not treat a reverse name alone as proof of ownership or authorization | Forward-confirmation test where applicable |
| Offchain resolution | Handle the selected resolver’s documented offchain flow; EIP-3668 is the relevant protocol reference | Gateway request/result and correct verification behavior |
| Record or registration writes | Use the active deployment, applicable permissions and wallet confirmation | Transaction receipt plus before/after state |
| AI integration | Use the building-with-AI guidance as development material | Demonstration that retrieved text cannot authorize a transaction |

**Network references:** Ethereum mainnet is chain **1**; Sepolia is **11155111**. RPC credentials depend on the chosen provider, and deployment addresses must come from the current ENS deployment documentation, not a remembered address or another network.

**Minimum ENS evidence pack:** name input, resolved records, selected network, implementation/version, normalization tests, failure behavior, and transaction evidence for any writes. Exact ENS-prize qualification remains unverified.

## 5. Uniswap: Choose Skills, SDKs, or the Trading API Deliberately

### 5.1 The four integration layers solve different problems

| Layer | What it provides | What it does not establish |
|---|---|---|
| Uniswap AI skills and repository | Agent/developer integration guidance and any executable material actually present in the selected skill | A continuously running bot, deployed service, audit or custody policy |
| SDKs | Local representations and protocol-specific calculations or transaction-building utilities | Fresh pool state, hosted routing, an RPC provider, or a wallet signer |
| Trading API | Hosted trading workflows according to the documented endpoint and route | Universal chain support, automatic wallet authorization, or guaranteed execution |
| Deployed protocol contracts | Actual onchain liquidity and execution interfaces | Deployment on every SDK-recognized chain or compatibility with every token |

**Recommendation:** Use the hosted API when its documented route covers the intended action; use SDKs when you need protocol-specific control and can supply the required state and execution infrastructure. Do not combine examples from incompatible SDK generations without testing.

### 5.2 Coverage of all 11 requested skills

The names below are all explicitly accounted for. Their **exact files, current supported actions, runnable examples, and dependency versions were not captured here**, so the table describes what to verify—not guaranteed capabilities.

Canonical sources: skills documentation and uniswap-ai repository.

| Skill | Engineering use to investigate | Required evidence before relying on it | Concrete demo artifact |
|---|---|---|---|
| **configurator** | Preparing supported integration or deployment configuration | Actual configuration schema, supported chains, defaults and validation | Validated configuration plus network/address checks |
| **copy-trade** | Reproducing a bounded trading intention from an observed source | Source interpretation, token/network mapping, stale-quote handling and spending limits | Source reference, derived trade, independent authorization and receipt |
| **dca-bot** | Repeated purchases under a defined schedule and budget | Whether scheduling, persistence, recovery and cancellation are implemented | Multiple controlled runs, cumulative spend and stop behavior |
| **deployer** | The deployment workflow actually documented by the skill | Exactly which contracts are deployed, supported networks, initialization and permissions | Deployment transaction, addresses, configuration and post-deployment checks |
| **index-bot** | Portfolio/index construction or rebalancing | Weighting, valuation source, supported assets, rebalancing and turnover constraints | Target versus actual weights and bounded trade plan |
| **liquidity-planner** | Planning a liquidity position | Protocol version, pool state, range/fee assumptions, and whether execution is included | Pool/range analysis and, if supported, position receipt |
| **pay-with-any-token** | Funding a payment through a supported conversion path | Supported source/destination assets, recipient amount, approvals and settlement semantics | Quote, authorization, swap/payment receipts and recipient balance change |
| **swap-integration** | Adding a swap workflow to an application | API/SDK dependency, quote lifecycle, approvals, wallet interaction and errors | Reproducible end-to-end swap |
| **swap-planner** | Producing and checking a trade plan | Freshness, route, slippage, price impact, minimum output and execution boundary | Human-readable plan matched to executable transaction |
| **v4-security-foundations** | Reviewing v4-specific design risks | Actual checklist scope, hook assumptions and references | Threat model and tests; **not** an audit claim |
| **viem-integration** | Connecting supported Uniswap flows to viem | Public/wallet clients, chain configuration, ABI, transaction preparation and supported signing paths | Simulation result, wallet confirmation and receipt |

A skill with a bot-like name is not proof that it contains a scheduler or production daemon. A security-oriented skill is not proof that a resulting contract is audited.

### 5.3 SDK versions and protocol boundaries

These are **observed versions**, not certified current recommendations.

| Package | Observed version | Role | Canonical package source |
|---|---:|---|---|
| `@uniswap/sdk-core` | **7.10.1** | Shared currency, amount, fraction and related primitives | Version page, source |
| `@uniswap/v2-sdk` | **4.21.11** | v2-specific models and utilities | Version page |
| `@uniswap/v3-sdk` | **3.31.11** | v3-specific pools, positions and transaction helpers | Version page |
| `@uniswap/v4-sdk` | **2.3.0** | v4-specific integration utilities | Version page |

Confirm package existence, peer dependencies, runtime requirements and changelogs before installation. Installing all four observed versions together is **not** established as a tested compatibility set.

For a project that has passed those checks, an explicit installation command such as `npm install @uniswap/sdk-core@7.10.1` is reproducible; an unqualified `@latest` install is not. Preserve the lockfile and selected example commit.

| Protocol | State and deployment considerations | Canonical deployment reference |
|---|---|---|
| v2 | Pair, reserves, token ordering and the correct factory/router deployment | v2 deployments |
| v3 | Pool state, fee tier, ticks/liquidity and the correct periphery contracts | v3 deployments |
| v4 | PoolManager, pool configuration, hooks and any hook-dependent behavior | v4 deployments |

Do not reuse an address across networks without checking the deployment manifest. For v4, successful execution may depend on the particular hook and its data requirements; a generic swap example does not establish compatibility.

### 5.4 Trading API: authentication, chain support, approval, quote, and signing

The canonical entry point is the Trading API documentation. Its documented API-key authentication and endpoint schemas—not an SDK chain enum—govern API usage.

Available findings mention a quote-schema enum containing **27 chain IDs**. The exact list is not retained here, and that number must **not** be interpreted as “27 chains support every operation.”

| Step | What to verify | Failure to avoid |
|---|---|---|
| API access | Current API base URL, key provisioning, `x-api-key` requirements and rate limits | Exposing an API key in public client code or a repository |
| Runtime support | The documented `/supported_chains` response for the intended protocol/action | Assuming every schema-listed chain supports swaps, orders and liquidity actions |
| Token selection | Chain, address, decimals, native/wrapped treatment and transfer behavior | Same symbol, different asset |
| Approval check | Current `/check_approval` schema and the spender/amount returned for the selected route | Approving a guessed router or unnecessary unlimited amount |
| Quote | Current `/quote` schema, route type, expiry, slippage and minimum output | Treating a stale quote as executable |
| Execution material | `/swap` or the route-specific documented workflow | Assuming every quote results in the same transaction type |
| Signing | Whether the route requires a transaction, typed-data authorization or order signature | Blindly signing opaque data |
| Settlement | Successful receipt or the route’s documented order status, plus final balances | Treating an accepted API response as completed settlement |

Where Permit2 is used, distinguish the token’s allowance to Permit2 from the route-specific authorization. Follow the Permit2 documentation; do not assume every token, wallet or route supports the same approval path.

**Quoting is not simulation, and simulation is not settlement.** Validate the actual sender, chain, spender, recipient, value and calldata; simulate where supported; then obtain the required wallet authorization and check the resulting receipt or order outcome.

### 5.5 Supported chains and local testing

A complete current API-supported-chain list is **unresolved** in this report. Ethereum **1**, Base **8453**, Arbitrum One **42161**, and Sepolia **11155111** are identifiers—not an asserted Trading API support matrix.

For each selected chain, record:

- Its runtime API support for the intended action.
- Official Uniswap deployment addresses.
- RPC provider and authentication requirements.
- Explorer and funding source.
- Token addresses and decimals.
- Any route-, hook-, wallet-, or token-specific limitations.

For local EVM tests, Anvil can provide a local or forked environment. Fork success demonstrates behavior against a particular state snapshot; it does not demonstrate public-network settlement or official event eligibility.

**Minimum Uniswap build path:** one supported-chain trade with a fresh quote, correct authorization, explicit wallet signing, successful settlement, and before/after balances. A quote-only planner is a useful engineering milestone, but its prize sufficiency is unknown.

## 6. Tachi: Do Not Equate Signet EVM With Ethereum RPC

The four distinct entry points are EVM documentation, the Signet MCP endpoint, the npm organization, and Taurus Vault.

### 6.1 Distinguish the execution and custody surfaces

| Surface | What must be established | What is not established here |
|---|---|---|
| Native Bitcoin/Signet | UTXO model, transaction construction, signing, fee policy, network and confirmation handling | Exact supported native-BTC operations and prerequisites |
| Tachi Signet EVM environment | Execution model, deployment process, contract calls, account/signature model and settlement relationship | Ethereum JSON-RPC compatibility, chain ID, standard wallet support and RPC URL |
| Contract token support | Exact contract/token standards, addresses, decimals, issuance and native-BTC relationship | ERC-20 compatibility, wrapped-BTC assumptions or a supported-token list |
| MCP | Transport, authentication, available tools, schemas and read/write separation | Whether the seed root is the transport URL, session requirements or a supported tool list |
| Taurus Vault | Product role, network, custody/authorization model, deposit/withdrawal flow and policies | Production readiness, audit status, supported assets, or mandatory human approval |

Bitcoin Signet is a Bitcoin testing environment, not an Ethereum chain ID. A contract-oriented API does not prove support for `eth_sendTransaction`, Ethereum wallet signing, ERC-20 allowances, or Uniswap contracts.

### 6.2 Versions need exact package identities

The retained observations are:

| Component label | Observed version | Verification needed |
|---|---:|---|
| Tachi | **0.3.0** | Exact package name, release and API surface |
| MCP | **0.10.0** | Whether this is a Tachi component, SDK dependency or service version |
| Vault core | **0.4.1** | Exact scoped package, exports and runtime |
| Aggregator | **0.4.5** | Exact package and its relationship to the vault or execution environment |

Use the official npm organization to map these labels to actual packages. No installation command is justified until that mapping and the selected package’s manifest are confirmed.

### 6.3 Minimum safe Tachi path

1. Identify the documented Signet environment and obtain test assets through its documented funding route.
2. Establish a read-only connection using the documented API or MCP transport.
3. Discover the actual supported tools and authentication requirements.
4. Choose one supported contract or Bitcoin operation.
5. Add bounded authorization and a human confirmation step for state-changing actions unless a documented, tested policy deliberately replaces it.
6. Execute with test assets and retain the environment identifier, request, approval record, transaction reference, receipt and final state.

**Recommended safeguards are not claimed product features.** Verify whether Tachi or Taurus Vault actually enforces recipient allowlists, amount and fee limits, expiration, cancellation, revocation, and human approval.

**Minimum evidence pack:** exact package versions, documented network, contract/token references, MCP tool schema if used, approval behavior, execution receipt, and balance/state changes. Tachi’s required chain ID, RPC, faucet, explorer, deployed contracts and supported token list remain unresolved.

## 7. x402 and MPP: Overlap Without Assumed Interoperability

Use the x402 documentation, x402 repository, and MPP documentation as separate protocol sources. Their shared machine-payment context does not establish wire compatibility.

| Boundary | What must match | Unsafe assumption |
|---|---|---|
| HTTP challenge | Status, headers, body schema and protocol version | Any HTTP 402 response is an x402 or MPP challenge |
| Payment method | Scheme, authorization format, asset and network | A native transfer can replace any supported payment scheme |
| Client retry | Credential/signature format and request binding | Renaming a header makes a client compatible |
| Verification | Rules for validating authorization and payment requirements | A valid signature proves settlement |
| Settlement | Submitter, finality, fees and failure semantics | Every protocol has the same facilitator role |
| Receipt | Receipt encoding, request correlation and independently verifiable outcome | A facilitator response is a universal receipt |
| Operations | Expiry, retry, idempotency and reconciliation | A retry may safely create another payment |

x402 has version-dependent wire details; select the exact supported specification and SDK release before implementing headers or payloads. MPP’s current methods and credential semantics must likewise come from its own documentation.

**No evidence here establishes that Blocky402 supports MPP, that an MPP client can call an x402 server unchanged, or that Hedera settlement is supported by a generic Ethereum payment adapter.** A bridge requires explicit implementation and tests for both sides.

For a paid-resource demo, preserve the entire non-secret trace: challenge, approved terms, authorization type, verification result, settlement reference, receipt and resource delivery. Test that unsuccessful settlement does not release the paid resource.

## 8. Minimum Builds and Evidence-Supported Combinations

These are minimum **engineering milestones**, not certified minima for official prizes.

| Candidate integration | Smallest useful build | Reusable components | Qualification still requiring confirmation |
|---|---|---|---|
| Hedera native HBAR | One bounded testnet transfer with independently checked settlement | Wallet/signing boundary, transaction manifest, receipt verifier | Required network, HBAR-specific conditions and any agent requirement |
| Hedera Agent Kit | One supported tool action connected to a real application | Policy layer, agent logs, approval interface | Whether Agent Kit is mandatory and which actions count |
| Blocky402 paid service | One protected endpoint with complete payment and delivery trace | HTTP client/server, pricing, receipt storage | Supported protocol, asset, facilitator and required settlement |
| ENS | Name-aware interface with validated resolution; add writes only if required | Identity display, address validation, network selection | Required ENSIP, record type, write operation or ENSv2 environment |
| Tachi | One documented Signet operation with authorization and receipt | Approval UX, limits, execution log | Supported environment, token/contract and vault/MCP requirement |
| Uniswap | One supported-chain trade with quote, authorization and settlement | Quote display, wallet boundary, simulation and receipt checks | Required skill/API/protocol, network and judging evidence |

A reusable architecture is a **name-aware, policy-bounded action interface** with pluggable execution adapters. This avoids forcing incompatible transaction models into one signer or assuming shared network support.

### 8.1 Practical combinations—and their boundaries

| Combination | Technically plausible design | Boundary that must remain explicit |
|---|---|---|
| ENS + Uniswap | Resolve/display an intended recipient and execute a supported swap/payment flow | Verify the resolved address and destination chain; a name is not authorization |
| ENS + Hedera | Use ENS-derived identity information in a Hedera application | Establish the correct address record and mapping; do not treat an Ethereum address as a native Hedera account ID |
| Hedera + paid API | Charge for an agent/tool response and verify settlement before delivery | Blocky402’s actual scheme and native/EVM support remain unverified |
| Uniswap + paid API | Convert a supported asset and pay a service through separately verified flows | A swap receipt is not automatically the service’s accepted payment proof |
| Tachi + name-aware agent | Resolve identity information, then request a supported Signet action | Bitcoin destinations and authorization are not ENS/EVM addresses by default |
| Multiple execution networks | Shared interface with distinct network adapters and receipts | Do not imply an atomic cross-chain operation or bridge without evidence |

The most defensible initial combination is **ENS-assisted identity/display plus one independently complete execution track**. Add another network only when it has its own demonstrated authorization, settlement and failure handling.

## 9. Reproducibility, Tests, and Version Caveats

### 9.1 A practical validation sequence

| Stage | Required check | Pass evidence |
|---|---|---|
| Dependency review | Runtime, package manager, manifests, release notes and peer dependencies | Version manifest and lockfile |
| Static configuration | Network, addresses, token decimals, endpoint provenance and permissions | Reviewed configuration with placeholders for secrets |
| Unit tests | Amount arithmetic, address/name handling, policy limits and state transitions | Repeatable test results |
| Sandbox/local tests | Mock/fork/local execution, documented assumptions | Environment version and deterministic fixtures |
| Public test-network test | Real signing and successful network execution | Receipt and explorer/mirror reference |
| Negative tests | Wrong network, stale quote, rejection, insufficient funds, service timeout and duplicate request | Expected safe outcomes |
| Demo rehearsal | Fresh environment and clean setup | Reproducible run matching the submitted commit |
| Submission audit | Correct program, live form, required artifacts and deadline | Submission confirmation |

Do not describe any example in this report as **tested**. Runnable status depends on the selected commit, credentials, network availability and dependency compatibility, none of which is fully established here.

### 9.2 Unattributed version observations excluded from sponsor claims

Additional observations mention **Blox SDK 2.0.2**, **contracts 1.4.0**, and **engine 1.1.0**. Their canonical repository/package identity and connection to this event are not established.

They are therefore **not** treated as an additional sponsor, supported dependency, or another name for Blocky402. This prevents an unsupported name association from entering the prize inventory.

## 10. Coverage Appendix: Every Distinct Seed

**Direct-inspection status:** “Unconfirmed” means that a successful direct inspection is not independently established in the available evidence. It does **not** mean an HTTP failure, that a resource is unavailable, or that its contents were absent.

| # | Seed | What it provides / usefulness | Overlap or canonical treatment | Direct inspection |
|---:|---|---|---|---|
| 1 | Hedera code snippets | Candidate implementation examples; useful after language, dependency and network review | Prefer the exact example and pinned commit over a copied snippet | Unconfirmed |
| 2 | Hedera code-repo directory | Repository discovery and context | Overlaps #1 but is not a replacement for repository manifests | Unconfirmed |
| 3 | Hedera developer tooling | Tool-discovery/navigation lead | Overlaps #4–6; use linked project documentation for implementation. Redirect or replacement not established | Unconfirmed |
| 4 | Hedera start building | Onboarding/navigation lead | Useful orientation; exact SDK setup belongs in linked current docs | Unconfirmed |
| 5 | Hedera documentation | Primary network, SDK and API documentation | Canonical documentation entry point; prefer operation-specific pages | Unconfirmed |
| 6 | Scaffold HBAR documentation | Application scaffolding lead | Exact repository, initializer and package mapping require verification | Unconfirmed |
| 7 | Hedera skills | Agent/developer skills and supporting material | Complementary to Agent Kit; not evidence of runtime transaction enforcement | Unconfirmed |
| 8 | Blocky402 | Payment-service/integration lead | Client, server, facilitator, supported schemes and canonical repository unresolved | Unconfirmed |
| 9 | Hedera Agent Kit | Agent integration source and examples | Use repository manifests, releases and selected framework example | Unconfirmed |
| 10 | ENSIP-25 | Requested normative specification source | Definition/status not recovered; no substitute should be invented | Unconfirmed |
| 11 | ENSIP-26 | Requested normative specification source | Definition/status not recovered; verify implementations separately | Unconfirmed |
| 12 | ENSIP-28 | Requested normative specification source | Definition/status not recovered; distinguish draft and supported behavior | Unconfirmed |
| 13 | ENSIP-31 | Requested normative specification source | Definition/status not recovered; no feature inference from numbering | Unconfirmed |
| 14 | ENSv2 overview | Architecture and rollout context | Complement with dated deployment references and active application behavior | Unconfirmed |
| 15 | ENS CLI | CLI implementation and setup source | Preview status/version and exact commit require confirmation | Unconfirmed |
| 16 | ENS building with AI | AI-oriented development resources | Useful guidance; not authorization or deployment evidence | Unconfirmed |
| 17 | Tachi EVM docs | Primary execution-environment documentation lead | Do not replace with generic Ethereum tutorials | Unconfirmed |
| 18 | Tachi Signet MCP | Remote service endpoint lead | Transport, authentication and supported tools unresolved; root URL is not proof of client compatibility | Unconfirmed |
| 19 | Tachi npm organization | Package discovery and version provenance | Use exact package/version pages and linked source repositories once identified | Unconfirmed |
| 20 | Taurus Vault | Vault application/service lead | Product prerequisites, supported assets and approval model unresolved | Unconfirmed |
| 21 | Agentic Markets prizes | Authoritative prize-roster starting point | Must be reconciled with event rules, deadlines and any separately identified follow-on program | Unconfirmed |
| 22 | Uniswap skills | Skill discovery and official guidance | Complement with exact repository files; all 11 requested names are covered above | Unconfirmed |
| 23 | Uniswap SDK overview | SDK selection and conceptual boundaries | Complement with package versions, examples and deployment manifests | Unconfirmed |
| 24 | Uniswap Trading API overview | Hosted API workflow and authentication | Current schemas and runtime support control; SDK enums are not a substitute | Unconfirmed |
| 25 | Uniswap AI repository | Skills, implementation material and examples actually present in the repository | Pin a reviewed commit; exact skill-file paths not established here | Unconfirmed |
| 26 | Uniswap SDK Core repository | Source, manifests and change history | Complementary to #27: source versus published artifact | Unconfirmed |
| 27 | Uniswap SDK Core package | Published package metadata and versions | Use an explicit version page plus lockfile; not an independently verified latest-version claim | Unconfirmed |

**Coverage result:** All **27 distinct seeds** are explicitly accounted for. None is declared unavailable merely because its direct-inspection status is unconfirmed; no unverified redirect is presented as a canonical replacement.

## 11. Resource Manifest to Freeze Before Building

| Manifest entry | Required contents | Primary source |
|---|---|---|
| Event identity | Original event versus follow-on program; official title and dated rules | Event home |
| Prize register | Every sponsor and prize, amounts, award counts, exact requirements and judging | Prize page |
| Submission register | Live form, required fields/artifacts, deadline, timezone and confirmation | Links from the official event |
| Hedera environment | Native/EVM choice, network, chain ID where applicable, SDK, RPC, mirror, faucet and deployments | Hedera docs |
| Hedera application | Snippet/scaffold/Agent Kit commit, package versions and runtime | Snippets, Scaffold, Agent Kit |
| Payment protocol | Exact specification version, scheme, asset, network, client/server/facilitator and receipt format | Blocky402, x402, MPP |
| ENS environment | Required ENSIPs, active deployment, resolver path, SDK/CLI commit and network | ENSv2, deployments |
| Tachi environment | Exact packages, signing model, Signet prerequisites, contracts, tokens, MCP and vault policies | Tachi docs, packages |
| Uniswap environment | Skills commit, SDK versions, API support response, deployments, token addresses and signing path | Skills, SDKs, Trading API |
| Validation bundle | Tests, simulation assumptions, public-network receipts, demo and limitations | Project-specific immutable artifacts |

Freeze this manifest before recording the final demo. A manifest that distinguishes **documented**, **observed**, **tested**, and **unresolved** is more auditable than a long list of unqualified links.

## 12. Unresolved Questions That Block a Complete Answer

1. **What is the full official prize and sponsor roster?** Exact titles, amounts, award counts, general prizes, and continuity awards remain unverified.
2. **What were the event dates, timezone and deadlines, and what was its status on 2026-12-06?**
3. **Was a separately governed follow-on program active?** If so, what were its application, eligibility, deliverable and payout rules?
4. **What are the binding participation rules?** Age, jurisdiction, team size, prior work, open source, multiple-prize eligibility and finalist obligations are unresolved.
5. **Where is the live submission form, and what exact artifacts does it require?**
6. **Which workshops, recordings, starter kits and example projects were officially linked to this event?** No event-specific list is substantiated here.
7. **What are the actual titles, statuses and normative definitions of ENSIP-25, -26, -28 and -31, and which implementations support them?**
8. **What dated evidence establishes ENSv2’s active mainnet and Sepolia behavior at the cutoff?**
9. **What does Blocky402 actually support?** Its packages, x402 version, native-HBAR/EVM schemes, facilitator, settlement evidence and any MPP compatibility remain unresolved.
10. **What are Tachi’s exact packages, network identifiers, RPC/API interfaces, faucets, explorers, contracts and supported tokens?**
11. **Does Taurus Vault require human approval, and what safeguards are enforced rather than merely recommended?**
12. **What is the current Uniswap action-by-action supported-chain matrix?** The reported **27-ID** quote enum is insufficient.
13. **Which exact files and runnable examples implement each of the 11 Uniswap skills, and which dependencies do they require?**
14. **Which observed package versions form a tested compatibility set?** Release observations alone do not answer that question.

Until these are resolved, this report supports **engineering preparation and evidence collection**, but not a claim of complete prize coverage or deadline-safe eligibility.

## References

### Event authority

- [ETHGlobal Agentic Markets event home](https://ethglobal.com/events/agenticmarkets)
- [ETHGlobal Agentic Markets prizes](https://ethglobal.com/events/agenticmarkets/prizes)

### Hedera and Blocky402

- [Hedera documentation](https://docs.hedera.com/)
- [Hedera networks](https://docs.hedera.com/hedera/networks)
- [Hedera JSON-RPC relay](https://docs.hedera.com/hedera/core-concepts/smart-contracts/json-rpc-relay)
- [Hedera code snippets](https://github.com/hedera-dev/hedera-code-snippets)
- [Hedera code-repository directory](https://docs.hedera.com/solutions/tools/code-repo)
- [Hedera developer tooling](https://hedera.com/developer-tooling/)
- [Hedera start building](https://hedera.com/start-building/)
- [Scaffold HBAR](https://docs.hedera.com/solutions/tools/scaffold-hbar)
- [Hedera skills](https://github.com/hedera-dev/hedera-skills)
- [Hedera Agent Kit](https://github.com/hashgraph/hedera-agent-kit-js)
- [Hedera Local Node](https://github.com/hashgraph/hedera-local-node)
- [Blocky402](https://blocky402.com/)
- [Hedera faucet](https://portal.hedera.com/faucet)
- [Mainnet RPC](https://mainnet.hashio.io/api), [testnet RPC](https://testnet.hashio.io/api), [previewnet RPC](https://previewnet.hashio.io/api)
- [HashScan mainnet](https://hashscan.io/mainnet), [testnet](https://hashscan.io/testnet), [previewnet](https://hashscan.io/previewnet)
- [Mainnet Mirror Node API](https://mainnet-public.mirrornode.hedera.com/api/v1), [testnet Mirror Node API](https://testnet.mirrornode.hedera.com/api/v1)

### ENS

- [ENSIP-25](https://docs.ens.domains/ensip/25/)
- [ENSIP-26](https://docs.ens.domains/ensip/26/)
- [ENSIP-28](https://docs.ens.domains/ensip/28/)
- [ENSIP-31](https://docs.ens.domains/ensip/31/)
- [ENSIP-15](https://docs.ens.domains/ensip/15/)
- [ENSv2 overview](https://docs.ens.domains/ensv2/overview/)
- [ENS deployments](https://docs.ens.domains/learn/deployments/)
- [ENS CLI](https://github.com/ensdomains/ens-cli)
- [ENS building with AI](https://docs.ens.domains/building-with-ai/)
- [ENSjs package](https://www.npmjs.com/package/@ensdomains/ensjs)
- [EIP-3668: Offchain Data Retrieval](https://eips.ethereum.org/EIPS/eip-3668)

### Tachi

- [Tachi EVM documentation](https://docs.tachibtc.com/evm/)
- [Tachi Signet MCP endpoint](https://mcp-signet.tachibtc.com/)
- [Tachi npm organization](https://www.npmjs.com/org/tachibtc)
- [Taurus Vault](https://vault.tachibtc.com/)

### Uniswap and local EVM validation

- [Uniswap AI skills](https://developers.uniswap.org/docs/uniswap-ai/skills)
- [Uniswap SDK overview](https://developers.uniswap.org/docs/sdks/overview)
- [Uniswap Trading API overview](https://developers.uniswap.org/docs/trading/overview)
- [Uniswap AI repository](https://github.com/Uniswap/uniswap-ai)
- [SDK Core source](https://github.com/Uniswap/sdk-core)
- [SDK Core package](https://www.npmjs.com/package/@uniswap/sdk-core)
- [SDK Core 7.10.1](https://www.npmjs.com/package/@uniswap/sdk-core/v/7.10.1)
- [v2 SDK 4.21.11](https://www.npmjs.com/package/@uniswap/v2-sdk/v/4.21.11)
- [v3 SDK 3.31.11](https://www.npmjs.com/package/@uniswap/v3-sdk/v/3.31.11)
- [v4 SDK 2.3.0](https://www.npmjs.com/package/@uniswap/v4-sdk/v/2.3.0)
- [v2 deployments](https://docs.uniswap.org/contracts/v2/reference/smart-contracts/v2-deployments)
- [v3 deployments](https://docs.uniswap.org/contracts/v3/reference/deployments/)
- [v4 deployments](https://docs.uniswap.org/contracts/v4/deployments)
- [Permit2 overview](https://docs.uniswap.org/contracts/permit2/overview)
- [Anvil overview](https://getfoundry.sh/anvil/overview/)

### Machine-payment protocols

- [x402 documentation](https://docs.x402.org/)
- [x402 source repository](https://github.com/coinbase/x402)
- [MPP documentation](https://mpp.dev/)

## References

1. *GitHub - Uniswap/uniswap-ai: AI tools for building on Uniswap — skills, plugins, and agents for any coding agent. · GitHub*. https://github.com/Uniswap/uniswap-ai
2. *npm | Profile*. https://www.npmjs.com/org/tachibtc
3. *@uniswap/sdk-core - npm*. https://www.npmjs.com/package/@uniswap/sdk-core
4. *Trading Overview | Uniswap Developers*. https://developers.uniswap.org/docs/trading/overview
5. *ENSv2 Overview | ENS Docs*. https://docs.ens.domains/ensv2/overview/
6. *Payment Preferences | ENS Docs*. https://docs.ens.domains/ensip/31/
7. *Agent Text Records | ENS Docs*. https://docs.ens.domains/ensip/26/
8. *Uniswap SDKs Overview | Uniswap Developers*. https://developers.uniswap.org/docs/sdks/overview
9. *GitHub - hedera-dev/hedera-skills · GitHub*. https://github.com/hedera-dev/hedera-skills
10. *Use MPP with x402 | MPP*. https://mpp.dev/guides/use-mpp-with-x402
11. *ENS Name Owned Accounts | ENS Docs*. https://docs.ens.domains/ensip/28/
12. *ENSIP-25: AI Agent Registry ENS Name Verification | ENS Docs*. https://docs.ens.domains/ensip/25/
13. *Agentic Markets*. https://ethglobal.com/events/agenticmarkets
14. *Uniswap Skills | Uniswap Developers*. https://developers.uniswap.org/docs/uniswap-ai/skills
15. *Blocky402 - HTTP Just Got Paid*. https://blocky402.com/
16. *GitHub - hashgraph/hedera-agent-kit-js · GitHub*. https://github.com/hashgraph/hedera-agent-kit-js
17. *Tachi MCP · AI agents on Tachi*. https://mcp-signet.tachibtc.com/
18. *ETHGlobal*. https://ethglobal.com/events/agenticmarkets/prizes
19. *EVM Smart Contracts | Tachi SDK*. https://docs.tachibtc.com/evm/
20. *ETHGlobal | Agentic Markets*. https://ethglobal.com/events/agenticmarkets/info
21. *Building with AI | ENS Docs*. https://docs.ens.domains/building-with-ai/
22. *GitHub - ensdomains/ens-cli: Agent-native CLI for the ENS protocol. Not production-ready. · GitHub*. https://github.com/ensdomains/ens-cli
23. *GitHub - hedera-dev/hedera-code-snippets: Short, Self Contained, Correct, Examples of code on Hedera · GitHub*. https://github.com/hedera-dev/hedera-code-snippets
24. *Swapping via the Uniswap API | Uniswap Developers*. https://developers.uniswap.org/docs/trading/swapping-api/getting-started
25. *Integration surfaces*. https://docs.bloxchain.app/developers/integration-surfaces
26. *blocky402.com*. https://blocky402.com/docs/testnet/
27. *blocky402.com*. https://blocky402.com/docs/networks/
28. *Scaffold HBAR: CLI for bootstrapping Hedera dApps*. https://docs.hedera.com/solutions/tools/scaffold-hbar
29. *blocky402.com*. https://blocky402.com/docs/quickstart/
30. *Api Reference*. https://blocky402.com/docs/api-reference/
31. *ETHGlobal | Agentic Markets*. https://ethglobal.com/events/agenticmarkets/info/start
32. *GitHub - tachibtc/tachi-sdk-ts: TypeScript SDK for Tachi · GitHub*. https://github.com/tachibtc/tachi-sdk-ts
33. *@tachibtc/tachi-mcp-server - npm*. https://www.npmjs.com/package/@tachibtc/tachi-mcp-server
34. *Bloxchain-Protocol/docs/getting-started.md at main · PracticalParticle/Bloxchain-Protocol · GitHub*. https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/docs/getting-started.md
35. *First VTXO in 30 Minutes | Tachi SDK*. https://docs.tachibtc.com/vtxo-quickstart
36. *ETHGlobal | Agentic Markets*. https://ethglobal.com/events/agenticmarkets/info/details
37. *Overview | Tachi SDK*. https://docs.tachibtc.com/vault/overview/
38. *Start building | Hedera*. https://hedera.com/start-building/
39. *Developer tooling | Hedera*. https://hedera.com/developer-tooling/
40. *GitHub - Uniswap/sdk-core: ⚙️ Code shared across TypeScript Uniswap SDK versions · GitHub*. https://github.com/Uniswap/sdk-core
41. *Hedera Developers Code Repository - Hedera*. https://docs.hedera.com/solutions/tools/code-repo
42. *Hedera Developer Docs*. https://docs.hedera.com/
43. *GitHub - ensdomains/contracts-v2 · GitHub*. https://github.com/ensdomains/contracts-v2
44. *@hashgraph/hedera-agent-kit - npm*. https://www.npmjs.com/package/@hashgraph/hedera-agent-kit
45. *@uniswap/v3-sdk - npm*. https://www.npmjs.com/package/@uniswap/v3-sdk
46. *@uniswap/v4-sdk - npm*. https://www.npmjs.com/package/@uniswap/v4-sdk
47. *Get supported chains: API Reference | Uniswap Developers*. https://developers.uniswap.org/docs/api-reference/get_supported_chains
48. *scaffold-hbar - npm*. https://www.npmjs.com/package/scaffold-hbar
49. *@ensdomains/ensjs - npm*. https://www.npmjs.com/package/@ensdomains/ensjs
50. *Swapping API Integration Guide | Uniswap Developers*. https://developers.uniswap.org/docs/trading/swapping-api/start-building/integration-guide
51. *@uniswap/v2-sdk - npm*. https://www.npmjs.com/package/@uniswap/v2-sdk
52. *Deployments | ENS Docs*. https://docs.ens.domains/learn/deployments
53. *Get a quote: API Reference | Uniswap Developers*. https://developers.uniswap.org/docs/api-reference/aggregator_quote
54. *Uniswap API FAQs | Uniswap Developers*. https://developers.uniswap.org/docs/trading/swapping-api/faqs
55. *ETHGlobal on X: "Nov 25, 17:00 UTC | Beginner's Workshop ...*. https://x.com/ETHGlobal/status/2128191683095642431
56. *ETHGlobal on X: "Get hands-on with the protocols powering ...*. https://x.com/ETHGlobal/status/2128191671137669263
57. *Testnets*. https://docs.hedera.com/networks/testnet
58. *Networks*. https://docs.hedera.com/networks
59. *How to Connect to Hedera Networks Over RPC*. https://docs.hedera.com/evm/tutorials/intermediate/json-rpc-connections
60. *Bloxchain-Protocol/official-deployed-addresses.json at main · PracticalParticle/Bloxchain-Protocol · GitHub*. https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json
61. *@bloxchain/contracts - npm*. https://www.npmjs.com/package/@bloxchain/contracts
62. *@bloxchain/sdk - npm*. https://www.npmjs.com/package/@bloxchain/sdk
63. *Localnet*. https://docs.hedera.com/hedera/networks/localnet
64. *Bloxchain-Protocol/sdk/typescript/CHANGELOG.md at main · PracticalParticle/Bloxchain-Protocol · GitHub*. https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/sdk/typescript/CHANGELOG.md
65. *uniswap-ai/packages/plugins/uniswap-trading-tools/skills/dca-bot/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-trading-tools/skills/dca-bot/SKILL.md
66. *uniswap-ai/packages/plugins/uniswap-trading/skills/swap-integration/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-trading/skills/swap-integration/SKILL.md
67. *uniswap-ai/packages/plugins/uniswap-cca/skills/deployer/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-cca/skills/deployer/SKILL.md
68. *uniswap-ai/packages/plugins/uniswap-trading-tools/skills/copy-trade/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-trading-tools/skills/copy-trade/SKILL.md
69. *uniswap-ai/packages/plugins/uniswap-driver/skills/liquidity-planner/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-driver/skills/liquidity-planner/SKILL.md
70. *uniswap-ai/packages/plugins/uniswap-cca/skills/configurator/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-cca/skills/configurator/SKILL.md
71. *uniswap-ai/packages/plugins/uniswap-trading/skills/pay-with-any-token/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-trading/skills/pay-with-any-token/SKILL.md
72. *uniswap-ai/packages/plugins/uniswap-driver/skills/swap-planner/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-driver/skills/swap-planner/SKILL.md
73. *uniswap-ai/packages/plugins/uniswap-hooks/skills/v4-security-foundations/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-hooks/skills/v4-security-foundations/SKILL.md
74. *uniswap-ai/packages/plugins/uniswap-trading-tools/skills/index-bot/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-trading-tools/skills/index-bot/SKILL.md
75. *uniswap-ai/packages/plugins/uniswap-viem/skills/viem-integration/SKILL.md at main · Uniswap/uniswap-ai · GitHub*. https://github.com/Uniswap/uniswap-ai/blob/main/packages/plugins/uniswap-viem/skills/viem-integration/SKILL.md
76. *Opening Ceremonies | Kartik Talwar at Agentic Markets 2026 - YouTube*. https://youtu.be/qfwRiejf7MQ
77. *How to Navigate the Uniswap Stack | Angela Ocando at Agentic Markets 2026 - YouTube*. https://youtu.be/QTiIJqsh2Vg
78. *x402-foundation/x402/specs/x402-specification-v2.md*. https://github.com/x402-foundation/x402/blob/main/specs/x402-specification-v2.md
79. *ENSv2 - Identity for Apps, Agents & Beyond | Prem Makeig & Kevin Krone at Agentic Markets 2026 - YouTube*. https://youtu.be/sCr12VXB-Ek
80. *Networks & Token Support*. https://docs.x402.org/core-concepts/network-and-token-support
81. [Frequently asked questions [Common questions about the Machine Payments Protocol]](https://mpp.dev/faq)
82. *Don’t Hand Agents the Master Key - Governed Accounts with Bloxchain | Jacob Hanouna, Agentic Markets - YouTube*. https://youtu.be/VQoCB836xfA
