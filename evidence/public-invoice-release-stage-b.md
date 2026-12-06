# Release Stage B progress — partial (2026-12-06)

Status: **in progress, not complete**. This note records only writes and reads verified by
12:53:46Z. Network: Ethereum Sepolia, chain ID 11155111. No key material is included.
Release run directory (outside the repo): `/root/.invoice-release-cc97d7c8`.

## Verified writes

| Write | Transaction | Block | Receipt |
| --- | --- | --- | --- |
| Registrar gas top-up: owner `0x687428a6fC5dCfE76eE602373b4960035fe2D8e3` → registrar `0x35027Ab996bbc273704a89bECa70AFa1EbC03785`, exactly 0.002 ETH | `0xcc48ec119caf2eae0e82131b30fc37a9ed5082589b1f9014467fb8144d7925c8` | 12282357 | success, 21,000 gas |
| Register `acme.invoice-financing-sandbox.eth` | `0x961372735a47290fb275be0c48f0e1f8096fa780ac9540adc038c917f409e764` | 12282360 | success, 384,648 gas |
| Register `forge.invoice-financing-sandbox.eth` | `0xb9285646fcae7165017f6125ab8192b1a54018144358786d7c878aea9eba8e77` | 12282369 | success, 384,672 gas |
| Agent A registry proxy `0x5D70594002027e88F25960e9156bCf02D773C4Ea` | `0x4f600b0feb9d2749050451ea7038c93bb92aa5a5ea1baf1942ba0e3795ce1fb6` | 12282369 | success, 902,962 gas |
| Agent A resolver proxy `0x678639d2997267336B0c3CB9c057570B101cB389` | `0x64e2fb1c030582a64e67d377e9399ff90599e5caa921f761a3594416bbae1286` | 12282371 | success, 1,135,150 gas |
| Agent B registry proxy `0xD09eB6678E3F0CfD901f33D06f74b18362242734` | `0x6c5f49fcd9ce1020f2bd48724fb18fd862d4b7343276f848490d4da6e1349213` | 12282373 | success, 902,962 gas |

The `acme` registration transaction was decoded and matched the approved envelope exactly:
registrar → app registry, nonce 0, gas 478,761, max fee 2 gwei, priority 1 Mwei,
`register("acme", 0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6,
0x4EC165A6C8b5157FF85F4999A73B70c8488896D1,
0x8e810dB1AC44Df56ff9B16a211c6b9bA5d15376e, 0, 1804337387)`.
The multi-label command subsequently stopped on a registrar nonce check; rerunning it for
`forge` alone submitted the transaction above.

## Independent read-only verification

At 2026-12-06T12:53:46.610Z, head 12282376 on PublicNode:

- `planExporterNamespace` returned `registered` for both `acme` and `forge` at the
  pinned block (head − 3). That reader checks the predicted proxies and implementations,
  owner/subregistry/resolver bindings, expiry, forward resolution, and role bounds.
- `agent-a.invoice-financing-sandbox.eth` returned `registration`: both predicted proxies
  are present and the remaining step is `register_exporter`.
- `agent-b.invoice-financing-sandbox.eth` returned `proxy_setup`: only
  `deploy_exporter_resolver` remains before registration. Predicted resolver
  `0x2b9f21c0A10809d3354AD70Cb06241f115490196` had no code.
- A block scan found Agent B's registry transaction above. The local
  `stage-b-agents-receipts.json` currently journals only Agent A's two receipts; reconcile
  Agent B's mined registry hash into the journal before resuming. **Do not resend it.**
- Registrar nonce was 2 (latest and pending) with balance 2,099,016,831,396,720 wei.
  Agent A nonce was 2; Agent B nonce was 1.

Reproduce the namespace checks with Node 24.19.0 and viem 2.58.10:

```sh
cd /root/agentic
node - <<'EOF'
const {createSepoliaReader}=require('./invoice-financing/public/chain.cjs');
const {planExporterNamespace}=require('./invoice-financing/public/namespace.cjs');
const c=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
const registrar='0x35027Ab996bbc273704a89bECa70AFa1EbC03785';
const paths=[
 ['acme','0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6'],
 ['forge','0xc0A1d7C7972749b7a0375A4297B85DAe102F4711'],
 ['agent-a','0xc0cfB542975b3c178B6344924608A1dD27c8abB5'],
 ['agent-b','0x6297ACe4dBA32BF36EbE171D33EE717386538A33']
];
(async()=>{
 const head=await c.getBlockNumber();
 for(const [exporterLabel,exporter] of paths){
  const ns=await planExporterNamespace(c,{registrar,exporter,exporterLabel,
   expiresAt:Math.floor(Date.now()/1000)+90*86400,blockNumber:head-3n});
  console.log(exporterLabel,ns.state,ns.steps.map(x=>x.stage));
 }
})().catch(e=>{console.error(e);process.exit(1);});
EOF
```

Expected now: `acme registered []`, `forge registered []`,
`agent-a registration [ 'register_exporter' ]`, and
`agent-b proxy_setup [ 'deploy_exporter_resolver' ]` until further writes occur.

## Remaining Stage B work

Agent B resolver deployment; register `agent-a`/`agent-b`; set agent address/endpoint
records; appoint Agent A as `receivables` delegate on both tenants; deploy both settlements;
apply and verify both lender policies; wrap/fund WETH; deploy deal-scoped sandbox recovery and
its exact allowance; final Stage B verification. No delegate, settlement, policy, funding,
recovery, deal, close, or payout write is claimed here.

## Operational notes

- Tenderly's free gateway returned HTTP 429 for `eth_simulateV1`; PublicNode served the
  registrar simulation after the registrar was topped up.
- PublicNode exposed a stale registrar transaction in its pending pool. The Stage B driver
  maps pending nonce reads to on-chain latest state for this workflow.
- PublicNode once returned `header not found` for state at a just-mined block; planning reads
  are pinned a few blocks behind head.
- **Code issue to fix before agent-record/verify commands:** `release-stage-b.cjs` hardcodes
  universal resolver `0x84e785Fa1523E7323b17Aa4d58ec4F0D48eA15C0`, but the canonical reader
  in `chain.cjs` uses `0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe`.

## Resume checkpoint

At 2026-12-06T12:57:52.053Z (Node 24.19.0, viem 2.58.10), a read-only PublicNode
check on Sepolia matched the mined Agent B registry transaction to the staged
sender, target, chain, nonce, value, gas, fee caps and calldata. The receipt's
block hash matched the canonical block at 12282373. The registry was present at
block 12282389 and the namespace read still returned only the resolver as missing.
The verified mined receipt was added to the local journal.

The staged Agent B resolver envelope (nonce 1, digest
`0xdf25a0d438b06cdd6f13734de6ec803f5378900e03698e230c9af549ba70fbf5`)
returned its expected address in a plain `eth_call`. Gas estimate was 1,185,366
against the staged limit of 1,422,440; the staged maximum fee was 0.00284488 test
ETH. This was a simulation, not a deployment. At block 12282389 the hard-coded
driver resolver had no code while the canonical resolver had 2,491 bytes.

Reproduce the resolver simulation before broadcasting:

```sh
cd /root/agentic
node - <<'JS'
const assert=require('node:assert/strict');
const v=require('viem');
const {createSepoliaReader}=require('./invoice-financing/public/chain.cjs');
const c=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
const digest='0xdf25a0d438b06cdd6f13734de6ec803f5378900e03698e230c9af549ba70fbf5';
const step=require('/root/.invoice-release-cc97d7c8/stage-b-agents.json').steps.find(s=>s.digest===digest);
(async()=>{
  assert.equal(await c.getChainId(),11155111);
  const args={account:step.from,to:step.to,data:step.data,value:BigInt(step.value)};
  const gas=await c.estimateGas(args);
  const {data}=await c.call(args);
  const [address]=v.decodeAbiParameters(v.parseAbiParameters('address'),data);
  assert.equal(address,step.expected.address);
  assert.ok(gas<=BigInt(step.gas));
  console.log({address,gas:String(gas)});
})().catch(e=>{console.error(e.shortMessage??e.message);process.exitCode=1});
JS
```

## Resolver deployment

The approved resolver-only transaction succeeded on Sepolia (11155111) at
block **12282409**, deploying `0x2b9f21c0A10809d3354AD70Cb06241f115490196`.
[Explorer receipt](https://sepolia.etherscan.io/tx/0xc3523e6dacd557f773f8571f50601b3c345f6e8fe462a8492080ebce62ab382b).
Gas used: 1,135,150. Actual fee: 0.0000011977399007 test ETH.

At 2026-12-06T13:02:09.051Z, Tenderly independently returned a successful
canonical receipt and 77 bytes of proxy code at the deployment block. The
transaction matched the staged envelope byte-for-byte for calldata; the
initial verification compared hex strings case-sensitively and was corrected
to compare bytes. PublicNode returned `registration` with only
`register_exporter` at block 12282410. Neither agent label was registered by
this write.

Reproduce with Node 24.19.0 and viem 2.58.10:

```sh
cd /root/agentic
node - <<'JS'
const assert=require('node:assert/strict');
const v=require('viem');
const {createSepoliaReader}=require('./invoice-financing/public/chain.cjs');
const {planExporterNamespace}=require('./invoice-financing/public/namespace.cjs');
const rpc=createSepoliaReader('https://sepolia.gateway.tenderly.co');
const reader=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
const d='/root/.invoice-release-cc97d7c8/';
const hash='0xc3523e6dacd557f773f8571f50601b3c345f6e8fe462a8492080ebce62ab382b';
const digest='0xdf25a0d438b06cdd6f13734de6ec803f5378900e03698e230c9af549ba70fbf5';
const step=require(d+'stage-b-agents.json').steps.find(s=>s.digest===digest);
(async()=>{
  assert.equal(await rpc.getChainId(),11155111);
  const r=await rpc.getTransactionReceipt({hash});
  assert.equal(r.status,'success');
  assert.equal(r.blockNumber,12282409n);
  assert.equal((await rpc.getBlock({blockNumber:r.blockNumber})).hash,r.blockHash);
  const tx=await rpc.getTransaction({hash});
  assert.deepEqual(v.hexToBytes(tx.input),v.hexToBytes(step.data));
  for(const k of ['from','to','chainId','nonce','value','gas','maxFeePerGas','maxPriorityFeePerGas'])
    assert.equal(String(tx[k]).toLowerCase(),String(step[k]).toLowerCase(),k);
  const code=await rpc.getCode({address:step.expected.address,blockNumber:r.blockNumber});
  assert.equal(v.size(code),77);
  const ns=await planExporterNamespace(reader,{registrar:require(d+'profile.json').registrar,
    exporter:step.from,exporterLabel:'agent-b',expiresAt:Math.floor(Date.now()/1000)+90*86400,
    blockNumber:12282410n});
  assert.equal(ns.state,'registration');
  assert.deepEqual(ns.steps.map(s=>s.stage),['register_exporter']);
  console.log(r.status, String(r.blockNumber), step.expected.address, ns.state);
})().catch(e=>{console.error(e.shortMessage??e.message);process.exitCode=1});
JS
```

The Stage B lookup regression returned null signer and endpoint before
switching to the shared resolver, and passed afterward.
`node --test invoice-financing/public/release-stage-b.test.cjs` passed 2/2.
`INVOICE_PROOF_DIR=/tmp/tmp.4jSFebpuf9/proof node --test --test-concurrency=3 invoice-financing/public/*.test.cjs invoice-financing/check.test.cjs invoice-financing/proof.test.cjs`
passed 85/85. Neither suite verifies live agent records or payouts.

## Agent registration preview

Both namespaces were ready at block 12282424. The [unsigned batch](public-invoice-agent-registration-preview.json)
binds the existing owner, registry and resolver for each label, registrar nonces 2 and 3,
zero ETH value, and a combined gas fee cap of 0.001908542 test ETH. At 13:05:06Z,
PublicNode simulated both calls in order with validation enabled. Both returned
status `0x1` and used 384,696 gas. No signatures or broadcasts.

Replay the exact batch against the recorded Sepolia block:

```sh
cd /root/agentic
node - <<'JS'
const assert=require('node:assert/strict');
const v=require('viem');
const {createSepoliaReader}=require('./invoice-financing/public/chain.cjs');
const {registrationDigest}=require('./invoice-financing/public/registrar-worker.cjs');
const {bundle}=require('./evidence/public-invoice-agent-registration-preview.json');
const c=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
(async()=>{
  assert.equal(await c.getChainId(),11155111);
  const calls=bundle.steps.map(s=>{
    assert.equal(registrationDigest(s),s.digest);
    return {type:'0x2',from:s.from,to:s.to,input:s.data,value:'0x0',...Object.fromEntries(
      ['gas','maxFeePerGas','maxPriorityFeePerGas','nonce'].map(k=>[k,v.toHex(BigInt(s[k]))]))};
  });
  const [result]=await c.request({method:'eth_simulateV1',params:[
    {validation:true,blockStateCalls:[{calls}]},v.toHex(BigInt(bundle.blockNumber))]});
  assert.equal(result.calls.length,2);
  result.calls.forEach((r,i)=>{
    assert.equal(r.status,'0x1');
    assert.ok(BigInt(r.gasUsed)<=BigInt(bundle.steps[i].gas));
    console.log(calls[i].nonce,r.status,BigInt(r.gasUsed).toString());
  });
})().catch(e=>{console.error(e.shortMessage??e.message);process.exitCode=1});
JS
```

## Agent registrations

Both exact, approved envelopes succeeded on Sepolia (11155111). Each used
384,696 gas. Neither sets an MCP endpoint nor appoints a delegate.

| Name label | Nonce | Block | Receipt | Fee (wei) |
| --- | ---: | ---: | --- | ---: |
| `agent-a` | 2 | 12282438 | [Sepolia receipt](https://sepolia.etherscan.io/tx/0xb4f877539204fcecd8e3b7bbd1ed3ea477a759394f18ec62e69afa22378a750d) | 399043622016 |
| `agent-b` | 3 | 12282442 | [Sepolia receipt](https://sepolia.etherscan.io/tx/0x758c6e53854807d0dd972ec3313a039a2ad94d3213092a9fe3e2763033d56357) | 397741041360 |

The initial full Tenderly check hit a provider limit. PublicNode verified
the first effect before the second send. At 13:08:50Z, PublicNode verified
both exact envelopes, owner, proxy bindings, expiry, forward resolution,
and registrar role bounds. Tenderly independently matched both receipt
block hashes. The signed hashes were journaled before sending; no resend.

Read-only verification (Node 24.19.0, viem 2.58.10):

```sh
cd /root/agentic
node - <<'JS'
const assert=require('node:assert/strict');
const {createSepoliaReader}=require('./invoice-financing/public/chain.cjs');
const {readExporterReceipt}=require('./invoice-financing/public/namespace.cjs');
const {bundle,expiresAt}=require('./evidence/public-invoice-agent-registration-preview.json');
const p=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
const t=createSepoliaReader('https://sepolia.gateway.tenderly.co');
(async()=>{
  assert.equal(await p.getChainId(),11155111);
  assert.equal(await t.getChainId(),11155111);
  for(const [i,raw] of bundle.steps.entries()){
    const label=['agent-a','agent-b'][i];
    const hash=['0xb4f877539204fcecd8e3b7bbd1ed3ea477a759394f18ec62e69afa22378a750d',
      '0x758c6e53854807d0dd972ec3313a039a2ad94d3213092a9fe3e2763033d56357'][i];
    const step={...raw,...Object.fromEntries(
      ['value','gas','maxFeePerGas','maxPriorityFeePerGas','maxCost'].map(k=>[k,BigInt(raw[k])]))};
    const effect=await readExporterReceipt(p,{step,hash,input:{
      registrar:step.from,exporter:step.expected.owner,exporterLabel:label,expiresAt}});
    assert.equal(effect.status,'success');
    assert.equal(effect.effectVerified,true);
    assert.equal(effect.blockNumber,BigInt([12282438,12282442][i]));
    const a=await p.getTransactionReceipt({hash});
    const b=await t.getTransactionReceipt({hash});
    assert.equal(b.status,'success');
    assert.equal(a.blockHash,b.blockHash);
    assert.equal(b.blockNumber,effect.blockNumber);
    console.log(label,effect.status,String(effect.blockNumber),hash);
  }
})().catch(e=>{console.error(e.shortMessage??e.message);process.exitCode=1});
JS
```
