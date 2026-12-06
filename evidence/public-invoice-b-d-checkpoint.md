# Stage B–D checkpoint

2026-12-06, uncommitted release working tree, Node 24.19.0, viem 2.58.10.

## Stage B: unsigned settlement batch

Ethereum Sepolia (11155111), simulation block 12282529, completed at
13:28:54Z. Both constructor calls succeeded in `eth_simulateV1` with
validation enabled. These are predictions, **not deployments**. Both
envelopes send zero ETH and have a combined gas cost cap of
0.00062045748 test ETH. Max fee: 0.02 gwei; max priority fee: 0.001 gwei.

| Tenant | Exporter signer | Nonce | Predicted address | Simulated gas | Maximum gas |
| --- | --- | ---: | --- | ---: | ---: |
| BYO | `0xb7ADdD70dF036439a5c571Ef9d24b2B20bED16f6` | 3 | `0x4E6C44Fb459e2C8d468c7B8e861942ff3D3080f4` | 12823252 | 15511430 |
| Sandbox | `0xc0A1d7C7972749b7a0375A4297B85DAe102F4711` | 2 | `0x21CCE2428D3995003d09eE7b9b8d51941d195B27` | 12823264 | 15511444 |

Exact envelope digests, in the same order:

- `0x5cf38c9e4174334065c2295e77ba2b43d0630beda6e548aa63ab79c2b5de6868`
- `0x90d61de691e1adb2a2417579059421e9397bbe18db7ae33b0400118aaf42534d`

Replay the saved unsigned batch without re-planning or broadcasting:

```sh
cd /root/agentic
node - <<'JS'
const assert=require('node:assert/strict'), v=require('viem');
const {createSepoliaReader}=require('./invoice-financing/public/chain.cjs');
const {registrationDigest}=require('./invoice-financing/public/registrar-worker.cjs');
const b=require('/root/.invoice-release-cc97d7c8/stage-b-settlement.json');
const c=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
(async()=>{
  assert.equal(await c.getChainId(),11155111);
  for(const s of b.steps){
    assert.equal(registrationDigest(s),s.digest);
    const call={type:'0x2',from:s.from,input:s.data,...Object.fromEntries(
      ['value','nonce','gas','maxFeePerGas','maxPriorityFeePerGas'].map(k=>[k,v.toHex(BigInt(s[k]))]))};
    const [result]=await c.request({method:'eth_simulateV1',params:[
      {validation:true,blockStateCalls:[{calls:[call]}]},v.toHex(BigInt(b.blockNumber))]});
    assert.equal(result.calls[0].status,'0x1');
    assert.ok(BigInt(result.calls[0].gasUsed)<=BigInt(s.gas));
    console.log(s.digest,BigInt(result.calls[0].gasUsed).toString());
  }
})().catch(e=>{console.error(e.shortMessage??e.message);process.exitCode=1});
JS
```

Public discovery still needs an HTTPS deployment and an external MCP
handshake. No endpoint, delegate, policy, funding, or recovery write
was made at this checkpoint. Stage C fresh payouts and rotation were not run.

## Stage D: wallet-free reference receipt

[Generated receipt](public-invoice-reference-receipt.html) uses the
previous single-tenant reference run, not fresh-tenant evidence. Generation
rechecked the two close outcomes and payout, compared the decoded quotes
and proofs, read historical delegates, and checked the v3 swap event.
PublicNode rejected an archive read; Tenderly completed the verification.

```sh
cd /root/agentic
SEPOLIA_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/check-reference-execution.cjs --receipt-html \
  > evidence/public-invoice-reference-receipt.html
node --test invoice-financing/public/receipt-view.test.cjs invoice-financing/public/release-stage-b.test.cjs
```

Chromium 158 rendered the local HTML with the historical-reference label,
the denied attempt, the 1 USDC replacement payout and the 4.667678 USDC
swap output. The full invoice JS suite passed 89/89. Nothing was hosted.

## Verified settlement deployments

Both approved contracts mined on Ethereum Sepolia (11155111). At 13:32:53Z
PublicNode verified the exact creation envelopes, deployed code and tenant
business identities; Tenderly matched the canonical receipt and address.

| Tenant | Contract | Block | Receipt | Fee (wei) |
| --- | --- | ---: | --- | ---: |
| BYO | `0x4E6C44Fb459e2C8d468c7B8e861942ff3D3080f4` | 12282543 | [Transaction](https://sepolia.etherscan.io/tx/0xbc12203c63fe4c0a13e64805c0d0cd18782a7980d0e34b370cbddc1e8150fcd9) | 26188901913096 |
| Sandbox | `0x21CCE2428D3995003d09eE7b9b8d51941d195B27` | 12282545 | [Transaction](https://sepolia.etherscan.io/tx/0xbae26b47dc6f752c8f893ca62d471fef6ced645c0ab29892f1d3565c6cc419d4) | 26241219691264 |

```sh
cd /root/agentic
node - <<'JS'
const assert=require('node:assert/strict'), v=require('viem');
const {createSepoliaReader}=require('./invoice-financing/public/chain.cjs');
const {readSettlementDeployment}=require('./invoice-financing/public/settlement-plan.cjs');
const artifact=require('./out/TenantClose.sol/TenantClose.json');
const d='/root/.invoice-release-cc97d7c8/';
const p=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
const t=createSepoliaReader('https://sepolia.gateway.tenderly.co');
(async()=>{
  assert.equal(await t.getChainId(),11155111);
  for(const [i,s] of require(d+'stage-b-settlement.json').steps.entries()){
    const {hash,address,digest}=require(d+'stage-b-settlement-attempt-'+i+'.json');
    assert.equal(digest,s.digest);
    const {namespace,config}=s.expected;
    const input={namespace,pairing:{chainId:11155111,exporter:s.from,
      governed:config.governed,lenderOwner:config.lenderSigner},verifier:config.verifier,
      issuerX:BigInt(config.issuerX),issuerY:BigInt(config.issuerY)};
    const step={...s,to:undefined,...Object.fromEntries(
      ['value','gas','maxFeePerGas','maxPriorityFeePerGas'].map(k=>[k,BigInt(s[k])]))};
    const a=await p.getTransactionReceipt({hash}), b=await t.getTransactionReceipt({hash});
    assert.equal(b.status,'success');assert.equal(a.blockHash,b.blockHash);
    assert.ok(v.isAddressEqual(b.contractAddress,address));
    const pin=await p.getBlockNumber()-3n;
    const r=await readSettlementDeployment(p,{input,artifact,step,hash,
      blockNumber:pin>b.blockNumber?pin:b.blockNumber});
    assert.equal(r.status,'success');assert.ok(v.isAddressEqual(r.settlement,address));
    console.log(r.status,address,hash,String(b.blockNumber));
  }
})().catch(e=>{console.error(e.shortMessage??e.message);process.exitCode=1});
JS
```

## Funding preview

At 13:33:52Z on Sepolia block 12282552, PublicNode simulated the three
exact calls from the [unsigned manifest](public-invoice-stage-b-funding-preview.json)
in nonce order with validation enabled. The BYO wrap and transfer used
133,058 and 129,186 gas; the treasury wrap used 133,058 gas. Decoded
WETH events matched both deposits and the exact transfer to the BYO
governed account. The treasury wrap is not a sandbox deal reservation
or payout. No funding transaction was signed or sent during the preview.

## Verified funding

The approved batch mined on Ethereum Sepolia (11155111). PublicNode verified
the exact envelopes and WETH events, and Tenderly independently matched all
three successful receipt block hashes.

| Action | Block | Receipt |
| --- | ---: | --- |
| BYO wrap | 12282555 | [Transaction](https://sepolia.etherscan.io/tx/0xe9e21db3679d60836b5ec82a313728a2353f994719f267358745d85639917f6c) |
| BYO governed funding | 12282557 | [Transaction](https://sepolia.etherscan.io/tx/0x69d256693e46ccd6ea4e449cc247b89f3877f2a7c6f74939da06e42dba613e92) |
| Sandbox treasury wrap | 12282559 | [Transaction](https://sepolia.etherscan.io/tx/0xba4f9e9462e6aae35e60d1a06a3d472bdac848ecf1c4e6747bd90b918f55ae07) |

At 13:36:18Z, PublicNode verified these WETH balances at block 12282559.
Reproduce with `balanceOf(address)` on WETH
`0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14`:

| Account | Address | Expected and observed raw WETH |
| --- | --- | ---: |
| BYO governed | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | 100000000000000 |
| Sandbox treasury | `0xB3f5cB49a450b49225588f9293aBf8DE856E94d2` | 300000000000000 |
| Sandbox governed | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | 0 |

No sandbox deal was funded and no close or payout was made.

## Lender guard preview

At 13:36:57Z on Sepolia (11155111), PublicNode simulated both owner-authorized
guard operations with validation enabled. Both returned outer success and
Bloxchain internal status `5`. The saved envelopes have zero ETH value,
nonce 0 for each relay, a 0.02 gwei max fee, a 0.001 gwei priority fee, and an
inner authorization expiry of `1796567808` (2026-12-06 14:36:48 UTC).
The combined maximum fee is 0.0004842444 test ETH. No guard transaction was sent.

| Mode | Relay signer | Governed account | Exact envelope digest |
| --- | --- | --- | --- |
| BYO | `0xb9D812f7ff77d848EEfEDa4DB14FE573658e4f1b` | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | `0xf91dbbd914246a6125e13e397178f154c8413ae5d14268403fa335446f7ed6fe` |
| Sandbox | `0x00a0289143D91442f0793EFECBc873C8Cf417b2F` | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | `0x6b24915d63484b85f7fd03c8670ff2a1c73954ec8b137cdab76a1398ac22394b` |

These configure the guard selectors and their exact allowed targets for
settlement and WETH approval. They do not grant the lender agent its role,
approve any WETH allowance, or close a deal. The local staged envelopes
contain owner signatures and must not be published. Subsequent role and
allowance envelopes must be simulated against the resulting on-chain state.

## Verified lender guards

Both approved writes mined on Ethereum Sepolia (11155111). PublicNode and
Tenderly agreed on the successful receipt block hashes and Bloxchain inner
outcome `5` (internal ID `1` on each governed account).

| Mode | Governed account | Block | Transaction |
| --- | --- | ---: | --- |
| BYO | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | 12282568 | [Receipt](https://sepolia.etherscan.io/tx/0xa7fe26f9fa37f2a27c47a21d56a509a4e657d8bd58a6323775cb57cd93fd5ab6) |
| Sandbox | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | 12282570 | [Receipt](https://sepolia.etherscan.io/tx/0x8002e6fe08ffc8a0716558916f6cef2b827180c01fbd762cfa48bd7da81e4a83) |

On PublicNode at each receipt block, query the governed account's
`getFunctionWhitelistTargets(bytes4)` as its lender owner using
`@bloxchain/contracts/abi/BasicAccount.abi.json`. The close selector
`0x187ec212` returned only the corresponding verified settlement address above.
The `approve(address,uint256)` selector `0x095ea7b3` returned only Sepolia WETH,
`0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14`. Observed at 13:38:40Z.
This does not prove an agent role or allowance was configured.

## Close-only roles preview

At 13:39:08Z, both exact role configurations simulated on Sepolia (11155111)
at block 12282574 and returned Bloxchain internal status `5`. Both use relay
nonce 1, zero ETH value, and max fee 0.02 gwei. Combined gas fee cap:
0.00064452492 test ETH. Owner authorizations expire at 14:39:00 UTC.

| Mode | Relay | Governed account | Lender agent | Digest |
| --- | --- | --- | --- | --- |
| BYO | `0xb9D812f7ff77d848EEfEDa4DB14FE573658e4f1b` | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | `0xDd557633ed8f9fB615813a895B9C3F727012Ca2A` | `0x9fd76f0993c7d6210ac9b9bd98ecbbc2312f6d1ad2df2d96b56a295b54c4a198` |
| Sandbox | `0x00a0289143D91442f0793EFECBc873C8Cf417b2F` | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | `0x3A4434B7703D723E5836EFc23E7d463199eF58Cd` | `0x9f75204ee291b986e310d6e64d098f97023df6a9a8744940cbd1037860225209` |

These configure the close-only agent roles and their corresponding relay
and owner permissions. They do not set or spend allowances. Simulated gas:
13,305,603 (BYO) and 13,305,591 (sandbox), within their limits of 16,113,130
and 16,113,116. No role transaction was broadcast. The private staged
envelopes include owner signatures; publish only the review metadata.

## Verified close-only roles

Both approved writes mined on Ethereum Sepolia (11155111). PublicNode and
Tenderly matched the successful receipts and Bloxchain internal outcome
`5`, internal ID `2` on each governed account.

| Mode | Governed account | Block | Transaction |
| --- | --- | ---: | --- |
| BYO | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | 12282578 | [Receipt](https://sepolia.etherscan.io/tx/0xbcf649cbf4fe29c9026d06c3916c417ab4d4cfc13d2306ed82bbaec1682386b9) |
| Sandbox | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | 12282580 | [Receipt](https://sepolia.etherscan.io/tx/0x205a8b138b347c59017cf732331ee7ab329eb5cc061cc9608fef057ee5fc71e2) |

At 13:40:26Z, `readLenderPolicy` from
`invoice-financing/public/governed-policy.cjs` returned `true` at both
receipt blocks with the review configurations. `getWalletRoles` as each
lender owner returned only `keccak256("INVOICE_AGENT")` for its lender
agent. No allowance was set by these writes.

## Settlement allowances preview

At 13:40:57Z, both exact owner-authorized allowances simulated at Sepolia
block 12282583. Each scoped approval allows its own settlement to pull
exactly 0.0001 test WETH from its governed account. Both simulations
returned Bloxchain internal status `5` and the expected WETH `Approval`
event. No WETH moves. No broadcast yet.

Both transactions send zero ETH value, use relay nonce 2, max fee 0.02
gwei and max priority fee 0.001 gwei. Combined maximum gas fee is
0.00009629454 test ETH. Owner authorizations expire at 14:40:48 UTC.

| Mode | Relay | Governed account | Settlement spender | Digest |
| --- | --- | --- | --- | --- |
| BYO | `0xb9D812f7ff77d848EEfEDa4DB14FE573658e4f1b` | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | `0x4E6C44Fb459e2C8d468c7B8e861942ff3D3080f4` | `0xdc7720907fc3bfd95801853e67fce1e80bc8bc698f88af5cf1dfd876e5069caf` |
| Sandbox | `0x00a0289143D91442f0793EFECBc873C8Cf417b2F` | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | `0x21CCE2428D3995003d09eE7b9b8d51941d195B27` | `0xccf135c86117246ca958479be85f161d71ef0bb655f9159a4a80ae2bc185b880` |

Gas used was 1,626,247 and 1,626,211 respectively. The private envelopes
include owner signatures and must not be published. This batch does not
set the deal-scoped sandbox recovery allowance.

## Verified settlement allowances

Both approved writes mined on Ethereum Sepolia (11155111); PublicNode and
Tenderly agreed on canonical receipt hashes, Bloxchain internal ID `3`
and status `5`, and the exact WETH `Approval` events. At 13:42:39Z,
PublicNode verified both allowances at their receipt blocks. No WETH
transferred and no recovery allowance was set.

| Mode | Governed account | Settlement spender | Block | Receipt |
| --- | --- | --- | ---: | --- |
| BYO | `0xf208466011Aa938c5AB20FdB3dB02b09BbD595dd` | `0x4E6C44Fb459e2C8d468c7B8e861942ff3D3080f4` | 12282589 | [Transaction](https://sepolia.etherscan.io/tx/0xf1ba130477144dc4ccc5409842db572a462d2bd74ee5de1f7b0374eb244aeebc) |
| Sandbox | `0xA30Babf7B3c733b480b955C2Ad05104684653f9f` | `0x21CCE2428D3995003d09eE7b9b8d51941d195B27` | 12282591 | [Transaction](https://sepolia.etherscan.io/tx/0x6b253fb6b80b087ff902eddbe53392eec88e98ec9e99bc7fe5b1c072bc0a7d35) |

Reproduce: fetch both receipts with PublicNode and Tenderly and compare
success, block hashes and `readInnerOutcomes` from Bloxchain SDK 2.0.2. Query
`allowance(address,address)` on WETH `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14`
on PublicNode at each listed block, with the governed account and settlement
spender as inputs. Each must return `100000000000000` raw WETH.
