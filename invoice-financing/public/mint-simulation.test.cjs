const {test}=require('node:test');
const assert=require('node:assert/strict');
const {encodeAbiParameters,parseAbiParameters,toHex}=require('viem');

test('an exact-gas mint simulation cannot fall back to a different canonical block',async()=>{
  const {simulateGovernedMint}=require('./governed-provision.cjs');
  const owner=toHex(1,{size:20}),factory=toHex(2,{size:20}),governed=toHex(3,{size:20});
  const blockNumber=42n,hash=toHex(4,{size:32}),gas=100000000n;
  const step={stage:'mint_governed',chainId:11155111,from:owner,to:factory,value:0n,data:'0x12345678',gasFloor:gas,expected:{governed}};
  const primary={getChainId:async()=>11155111,getBlock:async()=>({number:blockNumber,hash}),
    call:async()=>{throw Error('provider simulation reverted');}};
  let blockHash=hash,calls=0;
  const secondary={getChainId:async()=>11155111,getBlock:async()=>({number:blockNumber,hash:blockHash}),
    call:async request=>{
      calls++;
      assert.deepEqual(request,{account:owner,to:factory,data:step.data,value:0n,blockNumber,gas});
      return {data:encodeAbiParameters(parseAbiParameters('address'),[governed])};
    }};
  await assert.rejects(simulateGovernedMint(primary,{step,blockNumber}),/provider simulation reverted/);
  assert.equal(await simulateGovernedMint(primary,{step,blockNumber,simulationClient:secondary}),governed);
  blockHash=toHex(5,{size:32});
  await assert.rejects(simulateGovernedMint(primary,{step,blockNumber,simulationClient:secondary}),/canonical block/);
  assert.equal(calls,1);
});
