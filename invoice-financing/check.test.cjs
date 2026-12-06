const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inspect}=require('./check.cjs');
const owner='0x'+'12'.repeat(20);
const subregistry='0x'+'34'.repeat(20);
test('rejects any non-Sepolia RPC before reading contracts',async()=>{
  await assert.rejects(inspect({getChainId:async()=>1}),/Expected Sepolia/);
});
test('pins all reads to the same block and walks the live namespace',async()=>{
  const reads=[];
  const result=await inspect({
    getChainId:async()=>11155111,getBlockNumber:async()=>42n,
    getCode:async({blockNumber})=>{ assert.equal(blockNumber,42n);return '0x01'; },
    readContract:async call=>{
      assert.equal(call.blockNumber,42n);
      reads.push(call.args[0]);
      return call.functionName==='getSubregistry'?subregistry:owner;
    }
  },'Example');
  assert.deepEqual(reads,['example','example','receivables']);
  assert.deepEqual(result.exporter,{label:'example',owner,subregistry,delegate:owner});
});
