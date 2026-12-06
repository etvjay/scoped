const test=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {privateKeyToAccount,generatePrivateKey}=require('viem/accounts');
const {openOnboardingStore}=require('./onboarding.cjs');
const {ROOT}=require('./namespace.cjs');
const {createRegistrarWorker,createApprovedRegistrar,registrationDigest}=require('./registrar-worker.cjs');

test('registrar accepts only the approved registration envelope and never resends an ambiguous attempt',async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'registrar-worker-'));
  const store=openOnboardingStore(path.join(dir,'state.db'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  const registrar=privateKeyToAccount(generatePrivateKey()),exporter=privateKeyToAccount(generatePrivateKey()).address;
  const child='0x0000000000000000000000000000000000000021',resolver='0x0000000000000000000000000000000000000022';
  const expiresAt=2000;
  const abi=v.parseAbi(['function register(string,address,address,address,uint256,uint64) returns(uint256)']);
  const make=label=>({stage:'register_exporter',chainId:11155111,from:registrar.address,to:ROOT.registry,
    data:v.encodeFunctionData({abi,functionName:'register',args:[label,exporter,child,resolver,0n,BigInt(expiresAt)]}),
    expected:{owner:exporter,registry:child,resolver},nonce:7,gas:500000n,value:0n,
    maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:50000000000000n});
  let sent=0,approve=false;
  const client={getChainId:async()=>11155111,getTransactionCount:async()=>7,
    request:async()=>[{calls:[{status:'0x1',gasUsed:'0x100'}]}],
    async sendRawTransaction(){assert.ok(store.pending('first').hash);sent++;throw Error('RPC timeout');}};
  const worker=createRegistrarWorker({client,store,account:registrar,authorizeBroadcast:async()=>approve});
  const first=store.saveStep('first',make('first')),second=store.saveStep('second',make('second'));
  const input={registrar:registrar.address,exporter,exporterLabel:'first',expiresAt};
  await assert.rejects(worker({input:{...input,expiresAt:2001},item:first}),/scope/);
  await assert.rejects(worker({input,item:first}),/approval/i);
  assert.equal(sent,0);
  approve=true;
  const attempt=await worker({input,item:first});
  assert.equal(attempt.state,'unknown');
  assert.equal((await worker({input,item:first})).hash,attempt.hash);
  await assert.rejects(worker({input:{...input,exporterLabel:'second'},item:second}),/nonce/i);
  assert.equal(sent,1);
});

test('configured registrar returns an exact review and sends only the authorized envelope',async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'registrar-approval-'));
  const store=openOnboardingStore(path.join(dir,'state.db'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  const key=generatePrivateKey(),registrar=privateKeyToAccount(key);
  const exporter=privateKeyToAccount(generatePrivateKey()).address;
  const child='0x0000000000000000000000000000000000000021',resolver='0x0000000000000000000000000000000000000022';
  const expiresAt=2000;
  const abi=v.parseAbi(['function register(string,address,address,address,uint256,uint64) returns(uint256)']);
  const step={stage:'register_exporter',chainId:11155111,from:registrar.address,to:ROOT.registry,
    data:v.encodeFunctionData({abi,functionName:'register',args:['tenant',exporter,child,resolver,0n,BigInt(expiresAt)]}),
    expected:{owner:exporter,registry:child,resolver},nonce:3,gas:500000n,value:0n,
    maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:50000000000000n};
  const input={registrar:registrar.address,exporter,exporterLabel:'tenant',expiresAt};
  const item=store.saveStep('tenant',step);
  let sent=0;
  const client={getChainId:async()=>11155111,getTransactionCount:async()=>3,
    request:async()=>[{calls:[{status:'0x1',gasUsed:'0x100'}]}],async sendRawTransaction({serializedTransaction}){
      sent++;return v.keccak256(serializedTransaction);
    }};
  const options={store,client,key,registrar:registrar.address};
  assert.throws(()=>createApprovedRegistrar({...options,registrar:exporter}),/signer/);
  const digest=registrationDigest(step);
  const changed=registrationDigest({...step,nonce:4});
  assert.notEqual(changed,digest);
  const preview=await createApprovedRegistrar({...options,approved:[changed]})({input,item});
  assert.equal(preview.state,'approval_required');
  assert.equal(preview.digest,digest);
  assert.equal(sent,0);
  const approved=createApprovedRegistrar({...options,approved:[digest]});
  assert.equal((await approved({input,item})).state,'submitted');
  assert.equal((await approved({input,item})).state,'unknown');
  assert.equal(sent,1);
});
