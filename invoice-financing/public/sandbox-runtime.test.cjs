const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const v=require('viem');
const {generatePrivateKey,privateKeyToAccount}=require('viem/accounts');
const {openBudget,MAX_INPUT,WETH}=require('./funding.cjs');
const {createSandboxRuntime}=require('./sandbox-runtime.cjs');
const {configuredTreasury,treasuryDigest}=require('./sandbox-operator.cjs');
const address=n=>v.getAddress(v.toHex(n,{size:20}));

test('sandbox runtime journals one exact transfer, holds an ambiguous send, then reconciles the original hash',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-sandbox-'));
  const treasury=privateKeyToAccount(generatePrivateKey());
  const budget=openBudget({file:join(dir,'budget.sqlite'),cap:MAX_INPUT,treasury:treasury.address,cooldownSeconds:1});
  t.after(()=>{budget.close();rmSync(dir,{recursive:true});});
  const exporter=address(1),governed=address(2),settlement=address(3),lenderOwner=address(4);
  const config={governed,settlement,lenderOwner},pairingId='0x'+'42'.repeat(32),id='fresh-sandbox';
  const pair={mode:'sandbox',pairingId,exporter,governed,settlement,config};
  const deal={id,chainId:11155111,pairingId,config,terms:{recipient:exporter,amountIn:MAX_INPUT,advance:1000000n,
    deadline:500n,nonce:7n}};
  const hash='0x'+'24'.repeat(32);
  let ready=false,sent=0,originalHash=null,receipt=null;
  const client={
    getChainId:async()=>11155111,getBlock:async()=>({number:40n,hash,timestamp:100n,baseFeePerGas:1n}),
    getBlockNumber:async()=>40n,getTransactionCount:async()=>3,estimateGas:async()=>50000n,
    readContract:async req=>{
      if(req.functionName==='balanceOf'){assert.deepEqual(req.args,[treasury.address]);return MAX_INPUT;}
      assert.equal(req.functionName,'allowance');assert.deepEqual(req.args,[governed,settlement]);return MAX_INPUT;
    },
    async sendRawTransaction({serializedTransaction}){
      sent++;
      assert.equal(v.parseTransaction(serializedTransaction).nonce,3);
      originalHash=v.keccak256(serializedTransaction);
      assert.equal(budget.get(id).pendingFundingHash,originalHash);
      throw Error('RPC timeout after handoff');
    },
    async getTransactionReceipt({hash}){
      assert.equal(hash,originalHash);
      if(!receipt)throw Error('Not found');
      return receipt;
    }
  };
  const runtime=createSandboxRuntime({client,budget,deals:{get:()=>deal},journal:{get:()=>null},
    lookupPairing:async()=>pair,keeper:address(10),getDeployment:()=>({step:{},hash}),
    limits:{maxFeePerGas:2n,maxPriorityFeePerGas:0n,maxCost:120000n},now:()=>100,
    authorize:async({dealId,step})=>dealId===id&&step.nonce===3&&step.maxCost===120000n,
    sign:({to,data,gas,value,chainId,nonce,maxFeePerGas,maxPriorityFeePerGas})=>
      treasury.signTransaction({type:'eip1559',to,data,gas,value,nonce,chainId,maxFeePerGas,maxPriorityFeePerGas}),
    readPolicy:async()=>ready,readRecovery:async()=>({recovery:address(11)})});
  await assert.rejects(runtime.fund(id),/recovery/);
  assert.equal(budget.get(id),null);
  ready=true;
  assert.equal((await runtime.fund(id)).state,'funding_unknown');
  assert.equal((await runtime.fund(id)).state,'funding_unknown');
  assert.equal((await runtime.reconcile(id)).state,'funding_unknown');
  assert.equal(budget.committed(),MAX_INPUT);
  const transfer=v.parseAbiItem('event Transfer(address indexed from,address indexed to,uint256 value)');
  receipt={status:'success',transactionHash:originalHash,blockNumber:38n,blockHash:hash,logs:[{
    address:WETH,topics:v.encodeEventTopics({abi:[transfer],eventName:'Transfer',args:{from:treasury.address,to:governed}}),
    data:v.encodeAbiParameters(v.parseAbiParameters('uint256'),[MAX_INPUT])
  }]};
  assert.equal((await runtime.reconcile(id)).state,'funded');
  assert.equal(sent,1);
});

test('sandbox operator approval is bound to the deal, treasury and exact transfer envelope',async()=>{
  const key=generatePrivateKey(),treasury=privateKeyToAccount(key),dealId='sandbox-1';
  const step={stage:'fund_sandbox',chainId:11155111,from:treasury.address,to:WETH,data:'0x1234',
    nonce:2,gas:50000n,value:0n,maxFeePerGas:4n,maxPriorityFeePerGas:1n,maxCost:200000n};
  const digest=treasuryDigest({dealId,step});
  assert.throws(()=>configuredTreasury({key,treasury:address(7),approved:[digest]}),/signer/);
  const operator=configuredTreasury({key,treasury:treasury.address,approved:[digest]});
  assert.equal(operator.authorize({dealId,step}),true);
  assert.equal(operator.authorize({dealId:'other',step}),false);
  assert.equal(operator.authorize({dealId,step:{...step,nonce:3}}),false);
  await assert.rejects(operator.sign({...step,to:address(1)}),/scope/);
  const raw=await operator.sign(step);
  assert.equal(await v.recoverTransactionAddress({serializedTransaction:raw}),treasury.address);
});
