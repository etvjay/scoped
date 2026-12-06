const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const run=(...args)=>spawnSync(process.execPath,['scripts/pay-agent.cjs',...args],{encoding:'utf8'});
test('preflight rejects non-ENS names before contacting RPC',()=>{
 const r=spawnSync(process.execPath,['scripts/pay-agent.cjs','preflight','example.com'],
   {encoding:'utf8',env:{...process.env,SEPOLIA_RPC_URL:'http://127.0.0.1:1'}});
 assert.equal(r.status,2); assert.match(r.stderr,/Expected an \.eth name/);
});
test('preflight requires explicit RPC configuration',()=>{
 const r=spawnSync(process.execPath,['scripts/pay-agent.cjs','preflight','agent.eth'],
   {encoding:'utf8',env:{...process.env,SEPOLIA_RPC_URL:''}});
 assert.equal(r.status,2); assert.match(r.stderr,/SEPOLIA_RPC_URL/);
});
test('demo streams all five integrations without claiming real receipts',()=>{
 const r=run('demo','agent.eth'); assert.equal(r.status,0,r.stderr);
 const events=r.stdout.trim().split('\n').map(JSON.parse);
 assert.deepEqual(events.filter(e=>e.state==='completed').map(e=>e.step),['ens','uniswap','bloxchain','hedera','tachi']);
 assert.ok(events.every(e=>e.mode==='simulated'&&!e.transactionId));
});
test('denial stops before payment or anchoring',()=>{
 const r=run('demo','agent.eth','--deny'); assert.equal(r.status,1);
 assert.match(r.stdout,/"state":"denied"/); assert.doesNotMatch(r.stdout,/"step":"hedera"|"step":"tachi"/);
});
test('live execution fails closed without configuration',()=>{
 const r=run('execute','agent.eth'); assert.equal(r.status,2); assert.equal(r.stdout,'');
});
