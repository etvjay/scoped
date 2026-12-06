const {test}=require('node:test');
const assert=require('node:assert/strict');
const from='0x'+'12'.repeat(20), to='0xDa70306C98E97eCe36F997a21368e53298572991', hash='0x'+'56'.repeat(32);
const step={stage:'deploy_exporter_registry',chainId:11155111,from,to,data:'0x12345678',value:'0',nonce:7,
  gas:'100000',maxFeePerGas:'100000000',maxPriorityFeePerGas:'1000000',maxCost:'10000000000000'};
function store(){
  const rows=new Map();
  return {getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value),removeItem:key=>rows.delete(key)};
}
function fixture(overrides={}){
  return {request:async({method,params})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_accounts')return [from];
    if(method==='eth_getTransactionCount')return '0x7';
    if(method==='eth_sendTransaction'){
      assert.deepEqual(params,[{from,to,data:step.data,value:'0x0',nonce:'0x7',gas:'0x186a0',
        maxFeePerGas:'0x5f5e100',maxPriorityFeePerGas:'0xf4240'}]);
      return (overrides.send??(()=>hash))();
    }
    throw Error(method);
  }};
}
test('exact wallet submission is journaled and resumed without a second send',async()=>{
  const {createSubmission}=await import('./web/submission.mjs');
  const storage=store(),wallet=fixture();
  const run=()=>createSubmission({wallet,storage});
  const key={account:from,label:'fixture',previewId:7};
  assert.equal(await run().send(key,step),hash);
  assert.deepEqual(run().pending(key),{previewId:7,hash});
  await assert.rejects(run().send(key,step),/Check the original/);
  run().confirm(key,hash);
  assert.equal(run().pending(key),null);
});
test('registrar, changed fee, wrong chain, and ambiguous wallet outcomes fail closed',async()=>{
  const {createSubmission}=await import('./web/submission.mjs');
  const storage=store(),key={account:from,label:'fixture',previewId:7};
  const wallet=fixture({send:()=>{throw Error('Wallet connection lost');}});
  const run=createSubmission({wallet,storage});
  await assert.rejects(run.send(key,{...step,stage:'register_exporter'}),/exporter proxy/);
  await assert.rejects(run.send(key,{...step,maxCost:'1'}),/fee/);
  await assert.rejects(createSubmission({storage,wallet:{request:async()=> '0x1'}}).send(key,step),/Sepolia/);
  await assert.rejects(run.send(key,step),/original transaction/);
  assert.deepEqual(run.pending(key),{previewId:7,hash:null});
  await assert.rejects(run.send(key,step),/Check the original/);
});
