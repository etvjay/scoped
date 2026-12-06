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

test('a recovered hash must match the original reviewed transaction and mined receipt',async()=>{
  const {createFundingSubmission}=await import('./web/submission.mjs');
  const account='0x'+'22'.repeat(20),hash='0x'+'cd'.repeat(32);
  const context={account,dealId:'deal-fixture',stage:'wrap_weth'};
  const step={stage:'wrap_weth',chainId:11155111,from:account,to:WETH,data:'0xd0e30db0',
    value:'100000000000000',nonce:9,gas:'60000',maxFeePerGas:'100000000',
    maxPriorityFeePerGas:'1000000',maxCost:'106000000000000'};
  const rows=new Map();
  let sent,receipt=null, sends=0,tx;
  const wallet={request:async({method})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_accounts')return [account];
    if(method==='eth_getTransactionCount')return '0x9';
    if(method==='eth_getTransactionByHash')return tx;
    if(method==='eth_getTransactionReceipt')return receipt;
    throw Error('unexpected request');
  }};
  const request=wallet.request;
  wallet.request=async args=>{
    if(args.method!=='eth_sendTransaction')return request(args);
    sends++;[sent]=args.params;throw Error('lost response');
  };
  const storage={getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const options={wallet,storage,locks:{request:(_k,fn)=>fn()}};
  await assert.rejects(createFundingSubmission(options).send(context,step),/outcome unknown/i);
  const resumed=createFundingSubmission(options);
  tx={...sent,hash,input:sent.data,chainId:'0xaa36a7',nonce:'0x8'};
  await assert.rejects(async()=>resumed.recover({account},hash),/does not match/);
  assert.equal(resumed.pending({account}).hash,null);
  tx.nonce=sent.nonce;
  assert.equal(await resumed.recover({account},hash),'pending');
  assert.equal(resumed.pending({account}).hash,hash);
  await assert.rejects(resumed.send(context,step),/original transaction/);
  receipt={transactionHash:hash,from:account,to:WETH,blockHash:'0x'+'ab'.repeat(32),status:'0x1'};
  tx.blockHash=receipt.blockHash;
  assert.equal(await resumed.recover({account},hash),'success');
  assert.equal(resumed.pending({account}),null);
  assert.equal(sends,1);
});
