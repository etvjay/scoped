const {test}=require('node:test');
const assert=require('node:assert/strict');

test('only the reviewed exporter may start a zero-value settlement deployment, once per original hash',async()=>{
  const {createSettlementSubmission}=await import('./web/submission.mjs');
  const account='0x'+'12'.repeat(20),pairingId='0x'+'34'.repeat(32),hash='0x'+'56'.repeat(32);
  const data=new Map(),sent=[];
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const wallet={request:async({method,params})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_accounts')return [account];
    if(method==='eth_getTransactionCount')return '0x7';
    assert.equal(method,'eth_sendTransaction');
    assert.equal([...data.values()].some(x=>JSON.parse(x).hash===null),true);
    sent.push(params[0]);return hash;
  }};
  const options={wallet,storage,locks:{request:(_key,fn)=>fn()}};
  const step={stage:'deploy_settlement',chainId:11155111,from:account,data:'0x6080604052348015',value:'0',nonce:7,
    gas:'2000000',maxFeePerGas:'100000000',maxPriorityFeePerGas:'1000000',maxCost:'200000000000000',
    expected:{namespace:{exporterOwner:account},config:{payout:account}}};
  const context={account,pairingId},flow=createSettlementSubmission(options);
  await assert.rejects(flow.send(context,{...step,to:account}),/reviewed settlement/i);
  await assert.rejects(flow.send(context,{...step,value:'1'}),/reviewed settlement/i);
  assert.equal(await flow.send(context,step),hash);
  assert.deepEqual(sent,[{from:account,data:step.data,value:'0x0',nonce:'0x7',gas:'0x1e8480',
    maxFeePerGas:'0x5f5e100',maxPriorityFeePerGas:'0xf4240'}]);
  const reloaded=createSettlementSubmission(options);
  assert.deepEqual(reloaded.pending(context),{pairingId,hash});
  await assert.rejects(reloaded.send(context,step),/original transaction/i);
  reloaded.confirm(context,'0x'+'00'.repeat(32));
  assert.equal(reloaded.pending(context).hash,hash);
  reloaded.confirm(context,hash);
  assert.equal(reloaded.pending(context),null);
});
