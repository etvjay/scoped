# Release Stage A — fresh tenant provisioning on Sepolia (2026-12-06)

Status: **complete and verified on-chain**. Executed under the user-approved stage bundle
("as you execute each stage, remember to update the handoff" — approval given in session for
Sepolia-only staged writes with per-stage HANDOFF updates). Network: Ethereum Sepolia,
chain ID 11155111. All keys live outside the repo in a 0700 directory
(`/root/.invoice-release-cc97d7c8`, paths only — no key material here).

## Environment note learned during this stage

Sepolia activated the **Glamsterdam** fork (Oct 2026). Two consequences hit this stage:

1. EIP-2780-era repricing: a plain transfer to a **not-yet-existing account costs ~204,600 gas**
   (the old 21,000 floor no longer covers it). Funding to fresh wallets with a 100,000 gas
   limit reverted out-of-gas (tx `0xe41a7dca…`, verified on PublicNode, Tenderly and
   Blockscout). Fixed by sizing funding transfers at 300,000 gas.
2. Transfer of value emits logs and transfers are priced by state access; empty-value calls
   to fresh accounts priced at ~19,352 gas (observed).

Execution gotcha: staged envelopes travel through JSON with string numerics; signing a string
`value:"0"` produces non-canonical RLP (`0x00` value byte) that viem parses but every node
rejects ("failed to decode signed transaction"). `release-execute.cjs` now coerces all fields
to bigints before signing and tests the canonical re-serialization round-trip.

## Wallets and profile (addresses only)

| Role | Address |
| --- | --- |
| BYO exporter / solo lender owner (`acme.invoice-financing-sandbox.eth`) | `0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6` |
| BYO lender close-agent (gasless meta-tx signer) | `0xDd557633ed8f9fB615813a895B9C3F727012Ca2A` |
| BYO broadcaster | `0xb9D812f7ff77d848EEfEDa4DB14FE573658e4f1b` |
| BYO recovery | `0xdE41E8E0e5137bD799f2A9ACc6085613ef60445e` |
| Sandbox exporter (`forge.invoice-financing-sandbox.eth`) | `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711` |
| Sandbox lender owner (operator) | `0xbAC18364097cfC7724B216CB0b47144ec4BDF90E` |
| Sandbox lender close-agent | `0x3A4434B7703D723E5836EFc23E7d463199eF58Cd` |
| Sandbox broadcaster | `0x00a0289143D91442f0793EFECBc873C8Cf417b2F` |
| Sandbox recovery | `0x244B9764c6e2eFa429BCf7424482D85EBa5C9C8b` |
| Sandbox treasury (fixed, prefunded 0.0005 ETH) | `0xB3f5cB49a450b49225588f9293aBf8DE856E94d2` |
| Sandbox keeper | `0x23b666A361c37b8B6B90c7750CA4D20E496e91e7` |
| Outside agent A (delegate, `agent-a…` name) | `0xc0cfB542975b3c178B6344924608A1dD27c8abB5` |
| Outside agent B (independent rotation target) | `0x6297ACe4dBA32BF36EbE171D33EE717386538A33` |

## Funding (owner `0x687428a6fC5dCfE76eE602373b4960035fe2D8e3` → fresh wallets)

Plan: 11 transfers, 80.605 mETH total. Executed via `release-run.cjs fund`
(gas 300,000, maxFee 3 gwei, priority 1.5 Mwei, idempotent on balance check).

| Nonce | To (role) | Value (wei) | Tx | Status |
| --- | --- | --- | --- | --- |
| 24 | BYO exporter | 0 (stray no-op calldata tx, pre-fix) | `0x44e16483afe99bd16152fe322043689df286834869458cbfdc5564a3a92dce45` | success, no state change |
| 25 | BYO exporter | 1e16 | `0xe41a7dca584ceb860f8432b8eab2ec789692c0f352e3b2f93ec115b9197289a7` | **reverted** (Out of gas at 100k limit — Glamsterdam 204,600-gas new-account cost) |
| 26 | BYO exporter | 1e16 | `0x7d2b3302e5b1af51bb6a60c519b551c60ade43935225dbc7ca21d4a7dd095d66` | success (204,600 gas) |
| 27 | BYO broadcaster | 2e16 | `0xc88b92a2d15d4a9f2f1da226267c1e3ce1b00e4c4e21c61003f80b02e566d3b4` | success |
| 28 | Agent A | 6e15 | `0xd55517414b2757cb34c979af95576beea735e8505bb07d47654c84c8ab358b77` | success |
| 29 | Agent B | 6e15 | `0xd95835b213c55568f58011bd94fc09e1ff85ff99b5ef1f4d71f7877b77a24e29` | success |
| 30 | BYO recovery | 1e15 | `0xda6261d37f7a371d5d53321c1020b81f803cf071ba1647a6749308b7e1f86a12` | success |
| 31 | Sandbox exporter | 5.1e15 | `0xb821df326ce6220b277aba871d7df6887d5b0ee005a4df90a2e46f965868f175` | success |
| 32 | Sandbox lender owner | 1e16 | `0x1667561a0bb63b7c7d486af2c15697569322d4f4a3f60985630ac6780800d739` | success |
| 33 | Sandbox broadcaster | 2e16 | `0xca298de8b6bf746a0354af7878458897f40498fc7ecbf576d6869f554d85167c` | success |
| 34 | Sandbox treasury | 5e14 | `0xd46174cd6b9f38ccd6387047e681f324b92eb17c8b68d3690fcac96b765adffd` | success |
| 35 | Sandbox keeper | 1e15 | `0x05d194daed4a8270bd9fe7bfb7484eab9e8e4e0605089284e654a5598e53e36e` | success |
| 36 | Sandbox recovery | 1e15 | `0xacb95744a86f393516ac4b0f83f982f03eda06b7adfa1b08b83359bb31882081` | success |
| 37 | Sandbox recovery | 1e15 | `0xbee9e37819e7a187724e252803c34523c0e6c5bd4932b51031cc7c74813269b6` | success (duplicate top-up: stale balance read after the BigInt journal crash; harmless buffer) |

Full record: `/root/.invoice-release-cc97d7c8/funding.json`.

## Staging

`initial-bundle.cjs` with the release profile (PublicNode reads, Tenderly simulations),
block **12282294**: six steps, all `simulatedVia: separate`, predictions matched, `ready: true`.
Mint fee cap tightened from 2 gwei to 0.02 gwei before staging (worst case 0.002 ETH per mint
instead of 0.2; the approved caps were ceilings — this tightens them). Worst-case signer
bounds: BYO exporter 0.00707 ETH (funded 0.01), sandbox exporter 0.005088 (funded 0.0051),
sandbox lender owner 0.002 (funded 0.01). Bundle: `/root/.invoice-release-cc97d7c8/initial-bundle.json`.

## Execution (send → receipt, one send per envelope, never blindly retried)

| Stage | From | Tx | Block | Gas used | Cost (ETH) |
| --- | --- | --- | --- | --- | --- |
| BYO deploy_exporter_registry | BYO exporter | `0x38005148d940c8cae30a3432e7c7d1ef00593fac304a2938120ebd9747eccc37` | 12282307 | 902,962 | 0.0000018 |
| BYO deploy_exporter_resolver | BYO exporter | `0x32eaf10ed236b310f76d0eb58fbfda6903b103c0df74dcd4a25ecfcbb56cb7e5` | 12282309 | — | — |
| BYO mint_governed | BYO exporter (solo owner) | `0xa41cfdc2f0bf8293e2036a6630362cb5f5e6f48bbef426758954d3f97862c543` | 12282311 | 76,742,667 | 0.00015 |
| Sandbox deploy_exporter_registry | Sandbox exporter | `0xe81b5bff89c8c1dcf7dc4705e8da883341a5c18b7a1a386f6319b78a999a7f70` | 12282313 | 902,962 | 0.0000017 |
| Sandbox deploy_exporter_resolver | Sandbox exporter | `0x9c3f747e3f08c92b9fb69c7a710ced65d1b580c121b1f54ab918b426161ffe77` | 12282315 | — | — |
| Sandbox mint_governed | Sandbox lender owner | `0xc955c15bf5bfd2d9b941ab33ad14dbbb76a899112f7fd12cf77ad789ccfe2820` | 12282317 | 76,742,655 | 0.000156 |

An earlier BYO registry attempt (`0xa487f154…`) was **rejected pre-broadcast** by three
independent RPCs (PublicNode, Tenderly, 1rpc) with a decode error caused by the non-canonical
RLP above; it was never mined, then re-sent correctly. Journal:
`/root/.invoice-release-cc97d7c8/stage-a-receipts.json`.

## On-chain effect verification (block 12282321, PublicNode)

`planExporterNamespace` advanced past `proxy_setup` (both proxies exist at predicted addresses
with the pinned implementations) and `readGovernedPair` returned `minted` for both paths with
the exact predicted governed accounts and pairing IDs:

| Path | Registry proxy | Resolver proxy | Governed InvoiceClose | Pairing ID |
| --- | --- | --- | --- | --- |
| BYO `acme.…` | `0x4EC165A6C8b5157FF85F4999A73B70c8488896D1` | `0x8e810dB1AC44Df56ff9B16a211c6b9bA5d15376e` | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | `0xcdafc040c29ea387620a523a3b6eef7b69706a1a8fb0d5ccc78bbfae2e025582` |
| Sandbox `forge.…` | `0x0e8B0d413C94c0F4F01053F17cDcD4b9De97A559` | `0x5070fA2c2b90F55c5fD5b2EcaFE066415188b16f` | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | `0xa35997978d0d10e51934fac7d502df095cd6c7ebd54c015a3bb473ec563fe0f7` |

Verification artifact: `/root/.invoice-release-cc97d7c8/stage-a-verification.json`.
Mint gas matches the reference precedent (76,738,267 → 76,742,6xx). Labels are **not yet
registered** (registrar `register()` is Stage B), so the names do not resolve yet — expected.
