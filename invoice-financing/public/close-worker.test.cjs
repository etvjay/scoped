const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {openCloseJournal}=require('./close-journal.cjs');
const {sendPreparedClose}=require('./close-worker.cjs');
const signer=privateKeyToAccount(v.keccak256(v.toHex('isolated broadcaster')));
const step={chainId:11155111,stage:'close',from:signer.address,to:v.toHex(2,{size:20}),data:'0x12345678',
  value:0n,gas:500000n,nonce:8,maxFeePerGas:50n,maxPriorityFeePerGas:5n,maxCost:25000000n};
const attempt={dealId:'test-deal',quoteDigest:v.toHex(3,{size:32}),delegate:v.toHex(4,{size:20})};
const sign=overrides=>signer.signTransaction({type:'eip1559',chainId:step.chainId,nonce:step.nonce,to:step.to,
  data:step.data,value:step.value,gas:step.gas,maxFeePerGas:step.maxFeePerGas,maxPriorityFeePerGas:step.maxPriorityFeePerGas,
  ...overrides});

test('broadcaster cannot change calldata or send twice after timeout',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-broadcaster-'));
  const journal=openCloseJournal(join(dir,'close.db'));
  t.after(()=>{journal.close();rmSync(dir,{recursive:true});});
  let observed=[],client={getChainId:async()=>11155111,
    sendRawTransaction:async()=>{observed.push(journal.get(attempt.dealId));throw Error('simulated timeout');}};
  const send=raw=>sendPreparedClose({client,journal,step,attempt,raw});
  await assert.rejects(send(await sign({data:'0x98765432'})),/reviewed close/);
  assert.equal(journal.get(attempt.dealId),null);
  const raw=await sign(),hash=v.keccak256(raw);
  assert.deepEqual(await send(raw),{hash,state:'unverified'});
  assert.deepEqual(await send(raw),{hash,state:'unverified'});
  assert.deepEqual(observed.map(x=>x.hash),[hash]);
});
