const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {planGovernedMint}=require('./governed-provision.cjs');
const {openPairingStore,createPairingWorkflow}=require('./pairing-workflow.cjs');
const artifact=require('../../out/TenantClose.sol/TenantClose.json');

const address=n=>'0x'+String(n).padStart(40,'0');
const roles={chainId:11155111,exporter:address(1),lenderOwner:address(2),lenderAgent:address(3),
  broadcaster:address(4),recovery:address(5)};
const hash='0x'+'42'.repeat(32);

test('resume the original reviewed settlement after restart and never expose a pairing before verification',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-pair-'));
  const file=join(dir,'pairs.sqlite');
  let store=openPairingStore(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true});});
  const mint=await planGovernedMint(roles);
  const {governed,pairingId}=mint.expected;
  let minted=false,confirmed=false;
  const workflow=()=>createPairingWorkflow({store,artifact,issuer:{issuerX:1n,issuerY:2n},registrar:address(7),
    client:{getChainId:async()=>11155111,getBlock:async()=>({number:55n})},
    authenticate:async token=>token==='valid'?{exporter:address(1),label:'fresh'}:null,
    readExporter:async()=>({state:'registered',exporterRegistry:address(9)}),
    readGoverned:async()=>minted?{state:'minted',governed,pairingId}:{state:'mint_required',step:mint},
    review:async step=>({...step,nonce:8,gas:10n,maxFeePerGas:2n,maxPriorityFeePerGas:1n,maxCost:20n}),
    readSettlement:async(_,details)=>details.hash===hash?{status:confirmed?'success':'pending',settlement:address(10)}:{status:'blocked'}
  });
  const input={authorization:'valid',lenderOwner:roles.lenderOwner,lenderAgent:roles.lenderAgent,
    broadcaster:roles.broadcaster,recovery:roles.recovery,mode:'byo'};
  assert.equal((await workflow().next(input)).step.stage,'mint_governed');
  assert.equal(store.getRecord(pairingId),null);
  minted=true;
  const preview=await workflow().next(input);
  assert.equal(preview.step.stage,'deploy_settlement');
  await assert.rejects(workflow().next({...input,authorization:'forged'}),/authenticated/);
  await assert.rejects(workflow().next({...input,lenderAgent:address(12)}),/different pairing/);
  await assert.rejects(workflow().record({...input,hash:'0x'+'56'.repeat(32)}),/does not match/);
  assert.equal((await workflow().record({...input,hash})).state,'pending');
  store.close();
  store=openPairingStore(file);
  assert.deepEqual(await workflow().next(input),{state:'pending',pairingId,hash});
  assert.equal(store.getRecord(pairingId),null);
  confirmed=true;
  assert.equal((await workflow().next(input)).state,'paired');
  assert.equal(store.getRecord(pairingId).settlement.step.nonce,8);
  assert.equal(store.getRecord(pairingId).settlement.hash,hash);
  confirmed=false;
  assert.equal((await workflow().next(input)).state,'pending');
  assert.equal(store.getRecord(pairingId),null);
});

test('a sandbox request cannot choose its lender or proceed without configured sandbox roles',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-pair-'));
  const store=openPairingStore(join(dir,'pairs.sqlite'));
  t.after(()=>{store.close();rmSync(dir,{recursive:true});});
  const create=sandbox=>createPairingWorkflow({store,sandbox,authenticate:async()=>({exporter:address(1),label:'fresh'}),
    client:{getChainId:async()=>11155111,getBlock:async()=>({number:55n})}});
  await assert.rejects(create().next({mode:'sandbox'}),/Sandbox pairing is disabled/);
  await assert.rejects(create(roles).next({mode:'sandbox',lenderOwner:address(13)}),/Sandbox roles are fixed/);
});

test('a reviewed mint retains its original hash across restart before allowing settlement',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-mint-'));
  const file=join(dir,'pairs.sqlite');
  let store=openPairingStore(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true});});
  const mint=await planGovernedMint(roles);
  const {governed,pairingId}=mint.expected;
  let minted=false;
  const client={
    getChainId:async()=>11155111,getBlockNumber:async()=>57n,
    getBlock:async({blockNumber}={})=>({number:blockNumber??57n,hash:'canonical'}),
    getTransaction:async({hash:requested})=>({hash:requested,from:mint.from,to:mint.to,
      input:mint.data,value:0n,nonce:8,gas:mint.gasFloor,maxFeePerGas:2n,maxPriorityFeePerGas:1n,blockHash:'canonical'}),
    getTransactionReceipt:async({hash:requested})=>({transactionHash:requested,from:mint.from,to:mint.to,
      status:'success',blockNumber:minted?55n:57n,blockHash:'canonical'})
  };
  const workflow=()=>createPairingWorkflow({store,client,artifact,issuer:{issuerX:1n,issuerY:2n},
    authenticate:async()=>({exporter:roles.exporter,label:'fresh'}),
    readExporter:async()=>({state:'registered',exporterRegistry:address(9)}),
    readGoverned:async()=>minted?{state:'minted',governed,pairingId}:{state:'mint_required',step:mint},
    review:async step=>({...step,nonce:8,gas:step.gasFloor??10n,maxFeePerGas:2n,maxPriorityFeePerGas:1n})
  });
  const {exporter,chainId,...inputRoles}=roles;
  const input={mode:'byo',...inputRoles};
  assert.equal((await workflow().next(input)).step.from,roles.lenderOwner);
  assert.equal((await workflow().recordMint({...input,hash})).state,'pending');
  store.close();
  store=openPairingStore(file);
  assert.equal((await workflow().next(input)).hash,hash);
  await assert.rejects(workflow().recordMint({...input,hash:'0x'+'41'.repeat(32)}),/original mint/);
  minted=true;
  assert.equal((await workflow().recordMint({...input,hash})).state,'minted');
  assert.equal((await workflow().next(input)).step.stage,'deploy_settlement');
});
