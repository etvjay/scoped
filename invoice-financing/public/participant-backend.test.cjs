const test=require('node:test');
const assert=require('node:assert/strict');
const {createParticipantBackend}=require('./participant-backend.cjs');
const {WETH,MAX_INPUT}=require('./funding.cjs');

test('participant backend rechecks the persisted pairing and mode-specific funding before calling scoped signing',async()=>{
  const exporter='0x0000000000000000000000000000000000000021';
  const governed='0x0000000000000000000000000000000000000022';
  const settlement='0x0000000000000000000000000000000000000023';
  const pairingId='0x'+'a1'.repeat(32),blockNumber=40n;
  const config={governed,settlement};
  const deal={id:'fresh-deal',chainId:11155111,pairingId,config,terms:{
    recipient:exporter,advance:1000000n,amountIn:MAX_INPUT,deadline:200n}};
  let mode='byo',reserved=false,signing=0,policyReady=true;
  const backend=createParticipantBackend({
    client:{getChainId:async()=>11155111,async readContract(req){
      assert.equal(req.address,WETH);assert.equal(req.blockNumber,blockNumber);return MAX_INPUT;
    }},
    lookupPairing:async(id,block)=>{
      assert.equal(id,pairingId);assert.equal(block,blockNumber);
      return {mode,pairingId,governed,settlement,exporter,config};
    },
    budget:{get:id=>reserved&&id===deal.id?{state:'funded',pairingId,governed,exporter,
      amount:MAX_INPUT,expiresAt:200}:null},
    readPolicy:async (_,pairConfig,at)=>{
      assert.deepEqual(pairConfig,config);assert.equal(at,blockNumber);
      return policyReady;
    },
    buildClose:({verifiedFunding})=>async input=>{
      if(!await verifiedFunding(input))throw Error('Verified close funding is required');
      signing++;return {state:'submitted'};
    }
  });
  const input={deal,blockNumber,acceptance:{}};
  assert.equal((await backend.submitClose(input)).state,'submitted');
  policyReady=false;
  await assert.rejects(backend.submitClose(input),/funding/i);
  policyReady=true;
  mode='sandbox';
  await assert.rejects(backend.submitClose(input),/funding/i);
  reserved=true;
  assert.equal((await backend.submitClose(input)).state,'submitted');
  await assert.rejects(backend.submitClose({...input,deal:{...deal,config:{...config,business:99n}}}),/funding/i);
  assert.equal(signing,2);
});
