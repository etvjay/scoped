const test=require('node:test');
const assert=require('node:assert/strict');
const {toHex,zeroAddress}=require('viem');
const {address}=require('viem').getAddress?{address:null}:{};
const {planBundledSteps,readAgentRecords,agentRecordEndpoints}=require('./release-stage-b.cjs');
const {UNIVERSAL_RESOLVER}=require('./chain.cjs');

const n=x=>toHex(x,{size:20});

test('agent record staging requires an explicit public HTTPS endpoint per agent',()=>{
  assert.throws(()=>agentRecordEndpoints({AGENT_A_MCP_URL:'https://agent-a.example/mcp'}),/AGENT_B_MCP_URL/);
  assert.throws(()=>agentRecordEndpoints({AGENT_A_MCP_URL:'http://127.0.0.1:8787/mcp'}),/AGENT_A_MCP_URL/);
  assert.throws(()=>agentRecordEndpoints({AGENT_A_MCP_URL:'https://agent-a.example/mcp?token=private'}),/AGENT_A_MCP_URL/);
  assert.deepEqual(agentRecordEndpoints({AGENT_A_MCP_URL:'https://agent-a.example/mcp',
    AGENT_B_MCP_URL:'https://agent-b.example/mcp'}),{
    'agent-a':'https://agent-a.example/mcp','agent-b':'https://agent-b.example/mcp'
  });
});

test('settlement creation is estimated without a target and digested with the creation sentinel',async()=>{
  const client={getChainId:async()=>11155111,
    getBlock:async()=>({number:100n,baseFeePerGas:100000n}),getTransactionCount:async()=>0,
    getBalance:async()=>1000000000000000n,estimateGas:async req=>{
      assert.equal(req.to,undefined);
      return 1000000n;
    }};
  const bundle=await planBundledSteps(client,{steps:[
    {stage:'deploy_settlement',from:n(1),data:'0x6000',value:0n}
  ],feeBudget:{maxFeePerGas:20000000n,maxPriorityFeePerGas:1000000n}});
  assert.equal(bundle.steps[0].to,zeroAddress);
  assert.match(bundle.steps[0].digest,/^0x[0-9a-f]{64}$/);
});

test('Stage B verifies the agent address and endpoint through the shared resolver',async()=>{
  const signer=n(1),endpoint='https://agent.example/mcp';
  const records=await readAgentRecords({
    getEnsAddress:async req=>req.universalResolverAddress===UNIVERSAL_RESOLVER?signer:null,
    getEnsText:async req=>req.universalResolverAddress===UNIVERSAL_RESOLVER?endpoint:null
  },'agent-a.invoice-financing-sandbox.eth');
  assert.deepEqual(records,{signer,endpoint});
});

test('bundled steps estimate gas, pin fees, digest, and account per signer',async()=>{
  let calls=0;
  const client={getChainId:async()=>11155111,
    getBlock:async()=>({number:100n,baseFeePerGas:1000000n}),
    getTransactionCount:async()=>0,
    getBalance:async()=>5000000000000000n,
    estimateGas:async req=>{calls++;assert.ok(!('gas' in req));return 1000000n;}};
  const raw=[
    {stage:'deploy_proxy_a',from:n(1),to:n(9),data:'0x1234',value:0n},
    {stage:'deploy_proxy_b',from:n(1),to:n(9),data:'0x5678',value:0n},
    {stage:'wrap_weth',from:n(2),to:n(8),data:'0xd0e30db0',value:100000000000000n}];
  const bundle=await planBundledSteps(client,{steps:raw,feeBudget:{maxFeePerGas:2000000000n,maxPriorityFeePerGas:1000000n}});
  assert.deepEqual(bundle.steps.map(x=>x.nonce),[0,1,0]);
  assert.deepEqual(bundle.steps.map(x=>x.gas),[1200000n,1200000n,1200000n]);
  assert.equal(bundle.steps[0].digest.length,66);
  assert.equal(bundle.steps[0].maxCost,1200000n*2000000000n);
  assert.equal(calls,3);
  // realistic per-signer requirement: 2 steps x gas x (base+tip) x 2x margin
  assert.equal(bundle.limits.find(x=>x.signer===n(1)).requiredWei,2n*1200000n*2000000n*2n);
  await assert.rejects(planBundledSteps(client,{steps:raw,feeBudget:{maxFeePerGas:2n,maxPriorityFeePerGas:3n}}),/priority/);
  await assert.rejects(planBundledSteps(client,{steps:[{stage:'x',from:n(1),to:n(9),data:'0x1',value:0n}],
    feeBudget:{maxFeePerGas:2000000000n,maxPriorityFeePerGas:1000000n},maxGasPerStep:5n}),/Gas estimate outside cap/);
});
