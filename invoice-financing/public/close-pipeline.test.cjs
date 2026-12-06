const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const v=require('viem');
const {generatePrivateKey,privateKeyToAccount}=require('viem/accounts');
const {openCloseJournal}=require('./close-journal.cjs');
const {createClosePipeline}=require('./close-pipeline.cjs');

test('close approval survives restart and re-simulates exactly the reviewed envelope before one send',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-close-approval-')),file=join(dir,'close.sqlite');
  let journal=openCloseJournal(file);
  t.after(()=>{journal.close();rmSync(dir,{recursive:true});});
  const sender=privateKeyToAccount(generatePrivateKey());
  const delegate=v.getAddress(v.toHex(1,{size:20})),governed=v.getAddress(v.toHex(2,{size:20}));
  const deal={id:'deal-1',chainId:11155111,quoteDigest:v.toHex(4,{size:32}),config:{governed,broadcaster:sender.address}};
  let approve=null,reviewed=0,sent=0,valid=true;
  const simulated=[];
  const client={getChainId:async()=>11155111,getTransactionCount:async()=>4,
    async sendRawTransaction({serializedTransaction}){
      sent++;
      assert.equal(journal.get(deal.id).hash,v.keccak256(serializedTransaction));
      return v.keccak256(serializedTransaction);
    }};
  const pipe=()=>createClosePipeline({client,journal,limits:{},verifiedFunding:async()=>true,
    prepare:async()=>({delegate,quoteDigest:deal.quoteDigest,typedData:{}}),signLender:async()=>null,
    complete:async()=>({chainId:11155111,stage:'close',from:sender.address,to:governed,data:'0x1234',value:0n}),
    review:async (_,step)=>({...step,nonce:4,gas:5000n+BigInt(reviewed++),maxFeePerGas:5n,maxPriorityFeePerGas:1n,maxCost:25000n}),
    simulate:async (_,x)=>{
      simulated.push(x);
      if(!valid)throw Error('Cannot settle at new head');
    },
    signBroadcaster:async({chainId,to,data,value,nonce,gas,maxFeePerGas,maxPriorityFeePerGas})=>
      sender.signTransaction({type:'eip1559',chainId,to,data,value,nonce,gas,maxFeePerGas,maxPriorityFeePerGas}),
    authorizeBroadcast:async({hash})=>hash===approve
  });
  const input={deal,acceptance:{v:27},blockNumber:30n};
  const preview=await pipe()(input);
  assert.equal(preview.state,'approval_required');
  assert.equal(journal.get(deal.id),null);
  assert.equal(sent,0);
  assert.equal(journal.getDraft(deal.id,delegate).step.maxCost,25000n);
  const {stdout}=await promisify(execFile)(process.execPath,[join(__dirname,'review-close.cjs'),deal.id,delegate],{
    env:{INVOICE_CLOSE_DB:file}});
  const reviewedEnvelope=JSON.parse(stdout);
  assert.equal(reviewedEnvelope.hash,preview.hash);
  assert.equal(reviewedEnvelope.maxCostWei,'25000');
  assert.equal(reviewedEnvelope.signer,sender.address);
  assert.ok(!('data' in reviewedEnvelope));
  journal.close();journal=openCloseJournal(file);
  approve=preview.hash;
  valid=false;
  await assert.rejects(pipe()({...input,blockNumber:31n}),/new head/);
  assert.equal(sent,0);
  valid=true;
  assert.deepEqual(await pipe()({...input,blockNumber:32n}),{hash:preview.hash,state:'submitted'});
  assert.deepEqual(simulated.map(x=>x.blockNumber),[30n,31n,32n]);
  assert.deepEqual(simulated.map(x=>x.step.gas),[5000n,5000n,5000n]);
  assert.equal(reviewed,1);
  assert.equal(sent,1);
  assert.deepEqual(await pipe()({...input,blockNumber:33n}),{hash:preview.hash,state:'submitted'});
  assert.equal(sent,1);
});
