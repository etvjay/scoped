const test=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const artifact=require('../../out/SandboxRecovery.sol/SandboxRecovery.json');
const {planSandboxRecovery,readSandboxRecovery,readSandboxRecoveryIdentity,createRecoveryReadiness}=require('./recovery-plan.cjs');
const address=i=>v.getAddress(v.toHex(i,{size:20}));
const pair={mode:'sandbox',governed:address(1),settlement:address(2),config:{lenderOwner:address(3)}};
const scope={pair,treasury:address(4),keeper:address(5),amount:100000000000000n,quoteNonce:4n,expiresAt:500n};

test('sandbox recovery binds one quote and checks the exact live allowance before funding',async()=>{
  const step=planSandboxRecovery(scope,artifact);
  assert.equal(step.from,pair.config.lenderOwner);
  assert.equal(step.value,0n);
  assert.deepEqual(v.decodeAbiParameters(artifact.abi.find(x=>x.type==='constructor').inputs,
    '0x'+step.data.slice(artifact.bytecode.object.length)),
  [pair.governed,pair.settlement,scope.treasury,scope.keeper,scope.amount,scope.quoteNonce,scope.expiresAt]);
  const recovery=address(6),blockNumber=45n;
  const hash='0x'+'11'.repeat(32),blockHash='0x'+'22'.repeat(32);
  const deployed=v.getContractAddress({from:step.from,nonce:0n});
  const receipt={transactionHash:hash,from:step.from,to:null,contractAddress:deployed,blockHash,blockNumber:40n,status:'success'};
  const tx={hash,from:step.from,to:null,blockHash,input:step.data,nonce:0,value:0n};
  let allowance=scope.amount;
  const client={getChainId:async()=>11155111,getTransaction:async()=>tx,getTransactionReceipt:async()=>receipt,
    getBlockNumber:async()=>45n,getBlock:async()=>({hash:blockHash}),getCode:async()=> '0x6001',
    readContract:async req=>{assert.equal(req.blockNumber,blockNumber);
      if(req.functionName==='allowance'){assert.deepEqual(req.args,[pair.governed,deployed]);return allowance;}
      assert.equal(req.functionName,'reclaimed');assert.equal(req.address,deployed);return false;
    }};
  const input={scope,artifact,step:{...step,nonce:0},hash,blockNumber};
  assert.equal((await readSandboxRecovery(client,input)).recovery,deployed);
  allowance=0n;
  assert.equal((await readSandboxRecoveryIdentity(client,input)).recovery,deployed);
  assert.equal(await readSandboxRecovery(client,input),null);
  allowance=scope.amount;
  allowance+=1n;
  assert.equal(await readSandboxRecovery(client,input),null);
  receipt.contractAddress=recovery;
  allowance=scope.amount;
  assert.equal(await readSandboxRecovery(client,input),null);
  assert.equal(await readSandboxRecoveryIdentity(client,input),null);
});

test('treasury readiness uses only the persisted deal and recovery for the matching reservation',async()=>{
  const {governed,settlement}=pair,exporter=address(10);
  const row={requestId:'deal',pairingId:'pair',governed,exporter,amount:scope.amount,expiresAt:500};
  const deal={id:'deal',pairingId:'pair',config:{governed,settlement},terms:{
    recipient:exporter,amountIn:scope.amount,deadline:500n,nonce:4n,advance:1000000n}};
  const deployment={step:{nonce:7},hash:'0x'+'56'.repeat(32)};
  let reads=0;
  const ready=createRecoveryReadiness({client:{getBlock:async()=>({number:45n,timestamp:100n})},
    deals:{get:id=>id==='deal'?deal:null},getDeployment:id=>id==='deal'?deployment:null,
    treasury:scope.treasury,keeper:scope.keeper,artifact,readRecovery:async (_,req)=>{
      reads++;
      assert.equal(req.blockNumber,45n);
      assert.equal(req.scope.quoteNonce,4n);
      assert.equal(req.scope.expiresAt,500n);
      assert.equal(req.scope.treasury,scope.treasury);
      assert.equal(req.hash,deployment.hash);
      return {recovery:address(9)};
    }});
  const verified={...pair,pairingId:'pair',exporter};
  assert.equal(await ready({row,pair:verified}),true);
  assert.equal(await ready({row:{...row,expiresAt:501},pair:verified}),false);
  assert.equal(await ready({row:{...row,requestId:'other'},pair:verified}),false);
  assert.equal(reads,1);
});
