const {test}=require('node:test');
const assert=require('node:assert/strict');
const {planOwnFunding,WETH,MAX_INPUT}=require('./funding.cjs');

test('the lender wallet sends only exact bounded WETH wrap and transfer steps, once per original hash',async()=>{
  const {createFundingSubmission}=await import('./web/submission.mjs');
  const owner='0x'+'22'.repeat(20),governed='0x'+'33'.repeat(20),hash='0x'+'cd'.repeat(32);
  const [wrap,transfer]=planOwnFunding({chainId:11155111,lenderOwner:owner,governed,amount:MAX_INPUT});
  const review=(step,stage)=>({...step,stage,value:String(step.value),nonce:9,gas:'60000',
    maxFeePerGas:'100000000',maxPriorityFeePerGas:'1000000',maxCost:String(step.value+60000n*100000000n)});
  const wrapStep=review(wrap,'wrap_weth'),transferStep=review(transfer,'transfer_weth');
  const context={account:owner,dealId:'deal-fixture',stage:'wrap_weth'};
  const rows=new Map(),sent=[];
  const storage={getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const wallet={request:async({method,params})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_accounts')return [owner];
    if(method==='eth_getTransactionCount')return '0x9';
    assert.equal(method,'eth_sendTransaction');
    assert.equal([...rows.values()].some(v=>JSON.parse(v).hash===null),true);
    sent.push(params[0]);return hash;
  }};
  const options={wallet,storage,locks:{request:(_key,fn)=>fn()}};
  const flow=createFundingSubmission(options);
  await assert.rejects(flow.send(context,{...wrapStep,to:governed}),/reviewed WETH/i);
  await assert.rejects(flow.send(context,{...wrapStep,data:'0xa9059cbb'+ '00'.repeat(64)}),/reviewed WETH/i);
  await assert.rejects(flow.send(context,transferStep),/reviewed WETH|stage/i);
  await assert.rejects(flow.send(context,{...wrapStep,value:String(MAX_INPUT+1n)}),/reviewed WETH/i);
  assert.equal(await flow.send(context,wrapStep),hash);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,WETH);
  assert.equal(sent[0].value,'0x'+MAX_INPUT.toString(16));
  assert.equal(sent[0].data,'0xd0e30db0');
  const resumed=createFundingSubmission(options);
  assert.equal(resumed.pending(context).hash,hash);
  await assert.rejects(resumed.send(context,wrapStep),/original transaction/i);
  resumed.confirm({...context},'0x'+'00'.repeat(32));
  assert.equal(resumed.pending(context).hash,hash);
  resumed.confirm(context,hash);
  assert.equal(resumed.pending(context),null);
  // After the wrap clears, the transfer review for the same deal is independent.
  const transferContext={...context,stage:'transfer_weth'};
  const next=createFundingSubmission({...options});
  assert.equal(await next.send(transferContext,transferStep),hash);
  assert.equal(sent[1].value,'0x0');
  assert.equal(sent[1].data,transfer.data);
});
