const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const artifact=require('../../out/TenantClose.sol/TenantClose.json');
const {planSettlement,previewMarketQuote,readSettlementDeployment}=require('./settlement-plan.cjs');
const address=i=>v.getAddress(v.toHex(i,{size:20}));
const namespace={rootLabel:'financing',rootOwner:address(2),appRegistry:address(3),
  exporterLabel:'exporter-one',exporterOwner:address(4),exporterRegistry:address(5)};
const pairing={chainId:11155111,exporter:address(4),lenderOwner:address(6),governed:address(7)};

test('deployment bytecode pins exporter payout, governed account and one v3 route',()=>{
  const step=planSettlement({namespace,pairing,issuerX:1n,issuerY:2n},artifact);
  const args=v.decodeAbiParameters(artifact.abi.find(x=>x.type==='constructor').inputs,
    '0x'+step.data.slice(artifact.bytecode.object.length));
  assert.deepEqual(args[0],namespace);
  const c=args[1];
  assert.equal(c.payout,namespace.exporterOwner);
  assert.equal(c.governed,pairing.governed);
  assert.equal(c.lenderSigner,pairing.lenderOwner);
  assert.equal(c.fee,500);
  assert.equal(c.maxInput,100000000000000n);
  assert.equal(step.from,namespace.exporterOwner);
  assert.equal(step.to,undefined);
  assert.throws(()=>planSettlement({namespace,pairing:{...pairing,exporter:address(8)},issuerX:1n,issuerY:2n},artifact),/exporter/);
});

test('live quote preview enforces a pinned market path and refuses insufficient output',async()=>{
  let observed;
  const client={getChainId:async()=>11155111,simulateContract:async call=>{
    observed=call;return {result:[4500000n,0n,1,77000n]};
  }};
  const preview=await previewMarketQuote(client,{blockNumber:22n,amountIn:100000000000000n,advance:1000000n});
  assert.equal(preview.estimatedOutput,4500000n);
  assert.equal(preview.minimumOutput,1000000n);
  assert.equal(observed.blockNumber,22n);
  assert.equal(observed.args[0].fee,500);
  await assert.rejects(previewMarketQuote(client,{blockNumber:22n,amountIn:100000000000000n,advance:4500001n}),/output/);
});

test('settlement lookup requires the original creation receipt and unchanged deployed code',async()=>{
  const input={namespace,pairing,issuerX:1n,issuerY:2n};
  const step={...planSettlement(input,artifact),nonce:4};
  const hash='0x'+'12'.repeat(32),blockHash='0x'+'34'.repeat(32);
  const settlement=v.getContractAddress({from:step.from,nonce:4n});
  const authority=v.getContractAddress({from:settlement,nonce:1n});
  const business=BigInt(v.keccak256(v.encodeAbiParameters(
    v.parseAbiParameters('uint256,address,string,address,address,address'),
    [11155111n,authority,namespace.exporterLabel,namespace.exporterRegistry,step.from,step.from]
  )))%21888242871839275222246405745257275088548364400416034343698204186575808495617n;
  const receipt={transactionHash:hash,from:step.from,to:null,contractAddress:settlement,
    blockNumber:40n,blockHash,status:'success'};
  const tx={hash,from:step.from,to:null,blockHash,input:step.data,nonce:4,value:0n};
  let latestCode='0x6001';
  const client={getChainId:async()=>11155111,getTransaction:async()=>tx,getTransactionReceipt:async()=>receipt,
    getBlockNumber:async()=>45n,getBlock:async()=>({hash:blockHash}),
    getCode:async req=>{assert.equal(req.address,settlement);return req.blockNumber===40n?'0x6001':latestCode;},
    readContract:async req=>{assert.equal(req.address,settlement);assert.equal(req.blockNumber,44n);return business;}};
  const request={input,artifact,step,hash,blockNumber:44n};
  assert.deepEqual(await readSettlementDeployment(client,request),{status:'success',settlement,business});
  receipt.contractAddress=address(999);
  assert.equal((await readSettlementDeployment(client,request)).status,'blocked');
  receipt.contractAddress=settlement;
  latestCode='0x';
  assert.equal((await readSettlementDeployment(client,request)).status,'blocked');
  assert.equal((await readSettlementDeployment(client,{...request,step:{...step,data:'0x00'}})).status,'blocked');
});
