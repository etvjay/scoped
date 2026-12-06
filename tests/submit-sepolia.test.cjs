const {test}=require('node:test');
const assert=require('node:assert/strict');
const {submitSepolia}=require('../scripts/submit-sepolia.cjs');
const hash='0x'+'ab'.repeat(32);
const request={to:'0x'+'11'.repeat(20),data:'0x12345678',value:0n,gas:100000n,maxFeePerGas:2n,maxPriorityFeePerGas:1n,nonce:1};
test('submission emits hash before waiting and does not retry a reverted write',async()=>{
 const events=[];
 await assert.rejects(submitSepolia({
  publicClient:{getChainId:async()=>11155111,waitForTransactionReceipt:async()=>{
   assert.deepEqual(events.map(e=>e.state),['submitted']);
   return {status:'reverted',blockNumber:5n};
  }},
  wallet:{chain:{id:11155111},getChainId:async()=>11155111,sendTransaction:async tx=>{
   assert.equal(tx.to,request.to); assert.equal(tx.gas,request.gas); return hash;
  }},request,emit:e=>events.push(e)
 }),/reverted/);
 assert.deepEqual(events.map(e=>[e.state,e.transactionId]),[['submitted',hash],['reverted',hash]]);
});
test('wrong network prevents sending',async()=>{
 await assert.rejects(submitSepolia({
  publicClient:{getChainId:async()=>1},wallet:{sendTransaction:()=>assert.fail('must not send')},request
 }),/Sepolia/);
});
