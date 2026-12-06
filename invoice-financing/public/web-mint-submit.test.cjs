const {test}=require('node:test');
const assert=require('node:assert/strict');
const {planGovernedMint}=require('./governed-provision.cjs');

test('the lender wallet alone sends the reviewed official mint, once until original receipt verification',async()=>{
  const {createMintSubmission}=await import('./web/submission.mjs');
  const address=i=>'0x'+String(i).repeat(40);
  const exporter=address(1),owner=address(2),hash='0x'+'ab'.repeat(32);
  const roles={exporter,lenderOwner:owner,lenderAgent:address(3),broadcaster:address(4),recovery:address(5)};
  const raw=await planGovernedMint({chainId:11155111,...roles});
  const step={...raw,value:'0',nonce:7,gas:'100000000',maxFeePerGas:'20000000',
    maxPriorityFeePerGas:'1000000',maxCost:'2000000000000000'};
  const context={account:owner,exporter,pairingId:raw.expected.pairingId};
  let connected=exporter;
  const rows=new Map(),sent=[];
  const storage={getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const wallet={request:async({method,params})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_accounts')return [connected];
    if(method==='eth_getTransactionCount')return '0x7';
    assert.equal(method,'eth_sendTransaction');
    assert.equal([...rows.values()].some(v=>v.startsWith('{')&&JSON.parse(v).hash===null),true);
    sent.push(params[0]);return hash;
  }};
  const options={wallet,storage,locks:{request:(_key,fn)=>fn()}};
  const flow=createMintSubmission(options);
  await assert.rejects(flow.send(context,step),/wallet changed/i);
  connected=owner;
  await assert.rejects(flow.send(context,{...step,to:owner}),/reviewed governed mint/i);
  await assert.rejects(flow.send(context,{...step,data:step.data.replace('0'.repeat(24)+roles.recovery.slice(2),
    '0'.repeat(24)+address(6).slice(2))}),/reviewed governed mint/i);
  assert.equal(await flow.send(context,step),hash);
  assert.equal(sent.length,1);
  assert.equal(sent[0].from,owner);
  assert.equal(sent[0].to,'0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8');
  assert.equal(sent[0].data,step.data);
  const resumed=createMintSubmission(options);
  assert.equal(resumed.pendingFor(exporter).hash,hash);
  await assert.rejects(resumed.send(context,step),/original transaction/i);
  resumed.confirm(context,'0x'+'78'.repeat(32));
  assert.equal(resumed.pendingFor(exporter).hash,hash);
  resumed.confirm(context,hash);
  assert.equal(resumed.pendingFor(exporter),null);
});
