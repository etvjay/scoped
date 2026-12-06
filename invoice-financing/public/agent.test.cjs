const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {resolveAgent,executionOutcome}=require('./agent.cjs');
const address=n=>v.getAddress(v.toHex(n,{size:20}));
const hash=v.toHex(10,{size:32});
const args={chainId:11155111,exporterName:'exporter.example.eth',blockNumber:12281608n};
const reader=(overrides={})=>({
  getChainId:async()=>11155111,
  readPointer:async()=> 'agent-b.example.eth',
  resolveSigner:async()=>address(10),
  readDelegate:async()=>address(10),
  readEndpoint:async()=> 'https://agent.example.org/mcp',
  ...overrides
});

test('discovers replacement at one block without visiting the advertised endpoint',async()=>{
  const calls=[];
  const result=await resolveAgent(args,reader({readEndpoint:async(name,block)=>{
    calls.push([name,block]);return 'https://agent.example.org/mcp';
  }}));
  assert.deepEqual(calls,[['agent-b.example.eth',12281608n]]);
  assert.deepEqual(result,{name:'agent-b.example.eth',signer:address(10),endpoint:'https://agent.example.org/mcp',blockNumber:12281608n});
});
test('a stale discovery pointer stops before endpoint lookup',async()=>{
  let called=false;
  await assert.rejects(resolveAgent(args,reader({resolveSigner:async()=>address(9),readEndpoint:async()=>{called=true;}})),/authority_changed/);
  assert.equal(called,false);
});
test('wrong chain, missing and unsafe endpoints fail closed',async()=>{
  await assert.rejects(resolveAgent(args,reader({getChainId:async()=>1})),/Sepolia/);
  for(const endpoint of [null,'http://agent.example.org/mcp','https://127.0.0.1/a','https://a:b@agent.example.org/']){
    await assert.rejects(resolveAgent(args,reader({readEndpoint:async()=>endpoint})),/endpoint/);
  }
});
test('an outer success with internal denial stays denied; uncertain reads do not invite a retry',()=>{
  assert.deepEqual(executionOutcome({hash,receipt:'success',bloxStatus:6,recordMatches:true}),{hash,state:'denied'});
  assert.deepEqual(executionOutcome({hash,receipt:'success',bloxStatus:5,recordMatches:true,payoutVerified:true}),{hash,state:'confirmed'});
  for(const observed of [{receipt:'success',bloxStatus:5,recordMatches:true},{receipt:'success',bloxStatus:6},{}, {receipt:'success',bloxStatus:0}]){
    assert.deepEqual(executionOutcome({hash,...observed}),{hash,state:'unverified'});
  }
});
