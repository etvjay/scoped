const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,readFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {generatePrivateKey,privateKeyToAccount}=require('viem/accounts');
const v=require('viem');
const {registrationDigest}=require('./registrar-worker.cjs');
const {fundWallets,sendStagedBundle}=require('./release-execute.cjs');

const parseEnv=t=>Object.fromEntries(t.trim().split('\n').map(l=>l.split('=')));

test('fund sends exactly the listed transfers once and verifies balances',async()=>{
  const owner=privateKeyToAccount(generatePrivateKey());
  const a=privateKeyToAccount(generatePrivateKey()).address,b=privateKeyToAccount(generatePrivateKey()).address;
  let sent=0;
  const expected={[a]:123n,[b]:5n};
  const balances={};
  const client={getChainId:async()=>11155111,getTransactionCount:async()=>0n,
    async getBalance({address}){return balances[address]??0n;},
    async sendRawTransaction({serializedTransaction}){
      sent++;const tx=v.parseTransaction(serializedTransaction);
      const to=Object.keys(expected).find(x=>x.toLowerCase()===String(tx.to).toLowerCase());
      // Native funding: value carries the amount, calldata must be empty.
      assert.equal(tx.value,expected[to]);
      assert.ok(tx.input===undefined||tx.input==='0x');
      balances[to]=(balances[to]??0n)+expected[to];
      return v.keccak256(serializedTransaction);},
    waitForTransactionReceipt:async()=>({status:'success',blockNumber:44n}),
  };
  const result=await fundWallets({client,from:owner,transfers:[{address:a,amountWei:123n},{address:b,amountWei:5n}]});
  assert.equal(sent,2);
  assert.deepEqual(result.map(x=>x.status),['funded','funded']);
  // Idempotent rerun: both wallets already hold their amounts, nothing is sent.
  const again=await fundWallets({client,from:owner,transfers:[{address:a,amountWei:123n},{address:b,amountWei:5n}]});
  assert.deepEqual(again.map(x=>x.status),['already_funded','already_funded']);
  assert.equal(sent,2);
  await assert.rejects(fundWallets({client,from:owner,transfers:[{address:a,amountWei:0n}]}),/amount/);
  await assert.rejects(fundWallets({client,from:owner,
    transfers:[{address:v.zeroAddress,amountWei:1n}]}),/address/);
});

test('send-bundle signs only exact approved envelopes, resumes after crashes, never resends',async t=>{
  const keys=Array.from({length:2},()=>generatePrivateKey());
  const [w1,w2]=keys.map(k=>privateKeyToAccount(k));
  const dir=mkdtempSync(join(tmpdir(),'release-execute-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const out=join(dir,'receipts.json');
  const step=(stage,from,nonce)=>{const s={stage,chainId:11155111,from:from.address,to:w2.address,data:'0x1234',
    value:0n,nonce,gas:50000n,maxFeePerGas:2n,maxPriorityFeePerGas:1n,maxCost:100000n};
    s.digest=registrationDigest(s);return s;};
  const s1=step('deploy_a',w1,0),s2=step('deploy_b',w1,1),s3=step('mint',w2,0);
  // Staged bundles travel through JSON: every numeric field arrives as a
  // string. The executor must coerce before signing or nodes reject the raw
  // transaction as non-canonical RLP.
  const jsonSteps=JSON.parse(JSON.stringify([s1,s2,s3],(_,x)=>typeof x==='bigint'?String(x):x));
  const env=parseEnv(`K1=${keys[0]}\nK2=${keys[1]}`);
  const keysFor=from=>from===w1.address?'K1':'K2';
  let sent=0;
  const client={getChainId:async()=>11155111,
    async sendRawTransaction({serializedTransaction}){
      sent++;
      const tx=v.parseTransaction(serializedTransaction);
      // Canonical RLP: re-serializing the parsed transaction must reproduce
      // the exact bytes (a non-canonical 0x00 value byte would not).
      assert.equal(v.serializeTransaction(tx),serializedTransaction);
      const from=await v.recoverTransactionAddress({serializedTransaction});
      assert.ok([w1.address,w2.address].some(x=>x.toLowerCase()===from.toLowerCase()));
      assert.ok([w1.address,w2.address].some(x=>x.toLowerCase()===String(tx.to).toLowerCase()));
      return v.keccak256(serializedTransaction);},
    waitForTransactionReceipt:async({hash})=>({status:'success',blockNumber:40n,transactionHash:hash})};
  const first=await sendStagedBundle({client,steps:jsonSteps,keysEnv:env,keysFor,out});
  assert.equal(sent,3);
  assert.deepEqual(first.map(x=>x.status),['mined','mined','mined']);
  // A tampered envelope must refuse to sign.
  const tampered={...s1,digest:registrationDigest({...s1,nonce:9})};
  await assert.rejects(sendStagedBundle({client,steps:[tampered],keysEnv:env,keysFor,out}),/digest/);
  // Rerun: every step is already mined, nothing is sent.
  const rerun=await sendStagedBundle({client,steps:[s1,s2,s3],keysEnv:env,keysFor,out});
  assert.deepEqual(rerun.map(x=>x.status),['mined','mined','mined']);
  assert.equal(sent,3);
  // An ambiguous send is recorded and never retried.
  const s4=step('mint2',w2,1);
  const fail={...client,async sendRawTransaction(){sent++;throw Error('RPC timeout');}};
  await assert.rejects(sendStagedBundle({client:fail,steps:[s4],keysEnv:env,keysFor,out}),/timeout/);
  assert.equal(sent,4);
  const j=JSON.parse(readFileSync(out,'utf8'));
  const rec=j.find(x=>x.digest===s4.digest);
  assert.equal(rec.status,'ambiguous');
  // A provider that answers with a rejection broadcast nothing: the step is
  // recorded as rejected and a later run may retry it.
  const s5=step('mint3',w2,2);
  const decodeFail={...client,async sendRawTransaction(){sent++;throw Error('failed to decode signed transaction');}};
  await assert.rejects(sendStagedBundle({client:decodeFail,steps:[s5],keysEnv:env,keysFor,out}),/Rejected send/);
  assert.equal(sent,5);
  const j2=JSON.parse(readFileSync(out,'utf8'));
  assert.equal(j2.find(x=>x.digest===s5.digest).status,'rejected');
  const retry=await sendStagedBundle({client,steps:[s5],keysEnv:env,keysFor,out});
  assert.equal(retry[0].status,'mined');
  assert.equal(sent,6);
  // Contract creation: the zero-address sentinel signs as a creation tx.
  const create={stage:'deploy',chainId:11155111,from:w1.address,to:v.zeroAddress,data:'0x6080',
    value:0n,nonce:2,gas:60000n,maxFeePerGas:2n,maxPriorityFeePerGas:1n,maxCost:120000n};
  create.digest=registrationDigest(create);
  const createClient={...client,async sendRawTransaction({serializedTransaction}){
    const tx=v.parseTransaction(serializedTransaction);
    assert.equal(tx.to,undefined);
    return v.keccak256(serializedTransaction);},
    waitForTransactionReceipt:async({hash})=>({status:'success',blockNumber:41n,transactionHash:hash,
      contractAddress:'0x0000000000000000000000000000000000000042'})};
  const created=await sendStagedBundle({client:createClient,steps:[create],keysEnv:env,keysFor,out:out+'-create'});
  assert.equal(created[0].status,'mined');
});
