const {test}=require('node:test');
const assert=require('node:assert/strict');
const {decodeFunctionData,parseAbi}=require('viem');
const {planParticipantFunding}=require('./participant-funding.cjs');
const {openBudget}=require('./funding.cjs');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');

const account=i=>'0x'+String(i).repeat(40);
const [recipient,lenderOwner,lenderAgent,broadcaster,governed,settlement]=[1,2,3,4,5,6].map(account);
const config={governed,settlement,lenderOwner,lenderAgent,broadcaster};
const deal={id:'sep-funds',chainId:11155111,pairingId:'0x'+'42'.repeat(32),config,
  terms:{recipient,advance:1000000n,deadline:210n,amountIn:100000000000000n,nonce:17n},proof:{signals:[19n]}};
const setup=(mode)=>({deal,lookupPairing:async()=>({mode,config,exporter:recipient,pairingId:deal.pairingId,governed}),
  readPolicy:async()=>true,review:async step=>step});

test('BYO previews wrap or transfer only the missing WETH and never grants a broader allowance',async()=>{
  let balance=0n,ownerBalance=0n,allowance=1n,used=false;
  const client={getChainId:async()=>11155111,getBlock:async()=>({number:42n,timestamp:200n}),
    async readContract({blockNumber,functionName,args}){
      assert.equal(blockNumber,42n);
      if(functionName==='usedQuote'){assert.deepEqual(args,[17n]);return used;}
      if(functionName==='financed'){assert.deepEqual(args,[19n]);return false;}
      if(functionName==='allowance'){assert.deepEqual(args,[governed,settlement]);return allowance;}
      assert.equal(functionName,'balanceOf');
      return args[0]===governed?balance:ownerBalance;
    }};
  const plan=()=>planParticipantFunding({...setup('byo'),client});
  const approval=await plan();
  assert.equal(approval.state,'allowance_required');
  assert.equal(approval.operation.stage,'approve_funding');
  assert.equal(approval.operation.signer,lenderOwner);
  allowance=deal.terms.amountIn;
  balance=40000000000000n;ownerBalance=10000000000000n;
  const wrap=await plan();
  assert.equal(wrap.state,'wrap_required');
  assert.equal(wrap.step.value,50000000000000n);
  ownerBalance=60000000000000n;
  const transfer=await plan();
  assert.equal(transfer.state,'transfer_required');assert.equal(transfer.step.value,0n);
  assert.deepEqual(decodeFunctionData({abi:parseAbi(['function transfer(address,uint256)']),data:transfer.step.data}).args,
    [governed,60000000000000n]);
  balance=deal.terms.amountIn;
  assert.equal((await plan()).state,'ready');
  used=true;balance=0n;
  assert.equal((await plan()).state,'deal_consumed');
});

test('sandbox exhaustion and an ambiguous original funding hash survive reopening the real budget',async t=>{
  const base={...setup('sandbox'),client:{getChainId:async()=>11155111,getBlock:async()=>({number:42n,timestamp:200n}),
    readContract:async()=>false},
    sandboxCap:100000000000000n};
  const dir=mkdtempSync(join(tmpdir(),'browser-funding-'));
  const config={file:join(dir,'budget.sqlite'),cap:base.sandboxCap,treasury:account(7),cooldownSeconds:30};
  let budget=openBudget(config);
  t.after(()=>{budget.close();rmSync(dir,{recursive:true});});
  assert.equal((await planParticipantFunding(base)).state,'sandbox_unavailable');
  assert.equal((await planParticipantFunding({...base,budget})).state,'sandbox_approval_required');
  assert.equal(budget.get(deal.id),null);
  const identity={pairingId:deal.pairingId,exporter:recipient,governed,amount:deal.terms.amountIn,expiresAt:210};
  budget.reserve({requestId:deal.id,...identity},200);
  const hash='0x'+'99'.repeat(32);
  budget.beginFunding(deal.id,201,{hash,nonce:3});
  budget.close();budget=openBudget(config);
  assert.equal((await planParticipantFunding({...base,deal:{...deal,id:'sep-new'},budget})).state,'sandbox_exhausted');
  const pending=await planParticipantFunding({...base,budget});
  assert.equal(pending.state,'funding_unknown');assert.equal(pending.hash,hash);
});
