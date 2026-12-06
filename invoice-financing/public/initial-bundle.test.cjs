const test=require('node:test');
const assert=require('node:assert/strict');
const {getAddress,toHex}=require('viem');
const {planInitialBundle}=require('./initial-bundle.cjs');
const address=n=>getAddress(toHex(n,{size:20}));

test('initial bundle pins nonces across exporter and lender roles and lists any gas shortfall',async()=>{
  const exporter=address(1),other=address(2),registrar=address(99);
  const path=(mode,e,n)=>({mode,exporter:e,exporterLabel:mode+'-fresh',lenderOwner:mode==='sandbox'?address(60):e,
    lenderAgent:address(n),broadcaster:address(n+1),recovery:address(n+2)});
  const config={registrar,paths:[path('byo',exporter,10),path('sandbox',other,20)]};
  const step=(stage,from)=>({stage,chainId:11155111,to:address(40),from,value:0n,data:'0x1234',
    expected:{address:address(41)}});
  let pendingMismatch=false;
  const client={getChainId:async()=>11155111,getBlock:async()=>({number:99n,hash:toHex(8,{size:32}),baseFeePerGas:1n}),
    getTransactionCount:async({address:a,blockTag})=>a===exporter?3:pendingMismatch&&blockTag==='pending'?1:0,
    getBalance:async({address})=>address===exporter?50000000000000000n:0n,
    estimateGas:async()=>100000n,
    call:async req=>{assert.ok(!('maxFeePerGas' in req)&&!('stateOverride' in req),
      'Deploy previews must not override balances or enforce fee fields');
      return {data:toHex(41,{size:32})};}};
  const opts={readExporter:async(_,{exporter})=>({state:'proxy_setup',steps:[step('deploy_exporter_registry',exporter),
    step('deploy_exporter_resolver',exporter)]}),
    readGoverned:async(_,{lenderOwner})=>({state:'mint_required',
      step:{...step('mint_governed',lenderOwner),gasFloor:100000000n,expected:{governed:address(41)}}})};
  const bundle=await planInitialBundle(client,config,opts);
  assert.deepEqual(bundle.steps.map(x=>x.nonce),[3,4,5,0,1,0]);
  // 120000 gas ENS steps at a 2 gwei cap = 240000000000000 wei each; the mint
  // keeps the SDK 100M send floor under a 0.02 gwei fee cap so its worst case
  // is 2000000000000000 wei (0.002 ETH) instead of 0.2.
  assert.deepEqual(bundle.limits.map(x=>x.gasShortfallWei),[0n,480000000000000n,2000000000000000n]);
  assert.equal(bundle.ready,false);
  assert.equal(bundle.steps[2].maxCost,2000000000000000n);
  assert.equal(bundle.steps[2].maxFeePerGas,20000000n);
  assert.equal(bundle.steps[2].maxPriorityFeePerGas,1000000n);
  assert.equal(bundle.steps[0].maxFeePerGas,2000000000n);
  pendingMismatch=true;
  await assert.rejects(planInitialBundle(client,config,opts),/pending nonce/);
});

test('deploy previews may run on a separate simulation reader and always fail closed',async()=>{
  const exporter=address(1),other=address(2),registrar=address(99);
  const path=(mode,e,n)=>({mode,exporter:e,exporterLabel:mode+'-fresh',lenderOwner:mode==='sandbox'?address(60):e,
    lenderAgent:address(n),broadcaster:address(n+1),recovery:address(n+2)});
  const config={registrar,paths:[path('byo',exporter,10),path('sandbox',other,20)]};
  const step=(stage,from)=>({stage,chainId:11155111,to:address(40),from,value:0n,data:'0x1234',
    expected:{address:address(41)}});
  const base={getChainId:async()=>11155111,
    getBlock:async()=>({number:99n,hash:toHex(8,{size:32}),baseFeePerGas:1n}),
    getTransactionCount:async()=>0,getBalance:async()=>0n,estimateGas:async()=>100000n};
  const strict={...base,call:async()=>{throw Error('Execution reverted for an unknown reason');}};
  const opts={readExporter:async()=>({state:'proxy_setup',steps:[step('deploy_exporter_registry',exporter),
    step('deploy_exporter_resolver',exporter)]}),
    readGoverned:async()=>({state:'mint_required',
      step:{...step('mint_governed',address(60)),gasFloor:100000000n,expected:{governed:address(41)}}})};
  await assert.rejects(planInitialBundle(strict,config,opts),/Execution reverted/);
  let mintCalls=0;
  const simClient={getChainId:async()=>11155111,getBlock:base.getBlock,call:async request=>{
    if(request.gas===100000000n){assert.equal(request.blockNumber,99n);mintCalls++;}
    return {data:toHex(41,{size:32})};
  }};
  const bundle=await planInitialBundle(strict,config,{...opts,simClient});
  assert.equal(bundle.steps.length,6);
  assert.equal(mintCalls,2);
  assert.deepEqual(bundle.steps.map(x=>x.simulatedVia),
    ['separate','separate','separate','separate','separate','separate']);
});
