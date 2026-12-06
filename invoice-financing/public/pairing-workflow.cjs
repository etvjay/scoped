const {DatabaseSync}=require('node:sqlite');
const {isAbsolute}=require('node:path');
const {serialize,deserialize}=require('node:v8');
const {isDeepStrictEqual}=require('node:util');
const {getAddress,isHash}=require('viem');
const {ROOT,planExporterNamespace}=require('./namespace.cjs');
const {planGovernedMint,readGovernedPair,simulateGovernedMint}=require('./governed-provision.cjs');
const {planSettlement,readSettlementDeployment}=require('./settlement-plan.cjs');
const {reviewWalletStep}=require('./wallet-provision.cjs');
const {readProvisionReceipt}=require('./provision.cjs');

const roleKeys=['lenderOwner','lenderAgent','broadcaster','recovery'];

function openPairingStore(file){
  if(!isAbsolute(file))throw Error('Expected absolute pairing store path');
  const db=new DatabaseSync(file);
  try{db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS tenant_pairs (
      id TEXT PRIMARY KEY, identity BLOB NOT NULL, step BLOB NOT NULL,
      hash TEXT UNIQUE, confirmed INTEGER NOT NULL DEFAULT 0
    );`);}
  catch(error){db.close();throw error;}
  const select=db.prepare('SELECT identity,step,hash,confirmed FROM tenant_pairs WHERE id=?');
  const insert=db.prepare('INSERT OR IGNORE INTO tenant_pairs(id,identity,step) VALUES(?,?,?)');
  const attach=db.prepare('UPDATE tenant_pairs SET hash=? WHERE id=? AND hash IS NULL');
  const update=db.prepare('UPDATE tenant_pairs SET confirmed=? WHERE id=? AND hash=?');
  function get(id){
    const row=select.get(id);
    return row?{...row,identity:deserialize(row.identity),step:deserialize(row.step)}:null;
  }
  return {
    get,
    save(id,identity,step){
      insert.run(id,serialize(identity),serialize(step));
      return get(id);
    },
    attach(id,hash){
      attach.run(hash,id);
      const row=get(id);
      if(!row||row.hash!==hash)throw Error(id.startsWith('mint:')?'Resume with the original mint hash':'Resume with the original settlement hash');
      return row;
    },
    confirm:(id,hash,confirmed)=>update.run(Number(confirmed),id,hash),
    getRecord(id){
      const row=get(id);
      return row?.confirmed?{...row.identity,settlement:{step:row.step,hash:row.hash}}:null;
    },
    close:()=>db.close()
  };
}

function createPairingWorkflow({client,store,artifact,issuer,registrar,authenticate,limits,sandbox,simulationClient,
  readExporter=input=>planExporterNamespace(client,{...input,registrar}),
  readGoverned=readGovernedPair,readSettlement=readSettlementDeployment,
  review=(step,blockNumber)=>reviewWalletStep(client,step.stage==='mint_governed'?{
    step,signer:step.from,limits:{maxFeePerGas:20000000n,maxPriorityFeePerGas:1000000n,maxCost:2000000000000000n},
    simulate:()=>simulateGovernedMint(client,{step,blockNumber,simulationClient})
  }:{step,signer:step.from,limits})}){
  async function context(input){
    const claim=await authenticate(input.authorization);
    if(!claim)throw Error('Expected authenticated exporter');
    if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
    const {number:blockNumber}=await client.getBlock();
    if(typeof blockNumber!=='bigint'||blockNumber<0n)throw Error('Expected pinned pairing block');
    const {mode}=input;
    if(!['byo','sandbox'].includes(mode))throw Error('Unknown funding mode');
    if(mode==='sandbox'&&!sandbox)throw Error('Sandbox pairing is disabled');
    if(mode==='sandbox'&&roleKeys.some(key=>input[key]!==undefined))throw Error('Sandbox roles are fixed');
    const roles={chainId:11155111,exporter:getAddress(claim.exporter),
      ...Object.fromEntries(roleKeys.map(key=>[key,getAddress((mode==='sandbox'?sandbox:input)[key])]))};
    const {expected:{pairingId}}=await planGovernedMint(roles);
    const identity={mode,exporterLabel:claim.label,...roles,issuerX:issuer.issuerX,issuerY:issuer.issuerY};
    const existing=store.get(pairingId),mintKey='mint:'+pairingId,mint=store.get(mintKey);
    if([existing,mint].some(row=>row&&!isDeepStrictEqual(row.identity,identity)))throw Error('A different pairing is already in progress');
    const ns=await readExporter({exporter:roles.exporter,exporterLabel:claim.label,blockNumber});
    if(ns.state!=='registered')return {state:'onboarding_required',pairingId};
    const governed=await readGoverned(client,roles,blockNumber);
    if(governed.state==='mint_required'){
      if(existing)return {state:'blocked',pairingId};
      return {state:'wallet_review',pairingId,mintKey,mint,identity,blockNumber,step:governed.step};
    }
    if(governed.state!=='minted'||governed.pairingId!==pairingId)throw Error('Unexpected governed pairing');
    const deployment={namespace:{rootLabel:ROOT.label,rootOwner:ROOT.owner,appRegistry:ROOT.registry,
      exporterLabel:claim.label,exporterOwner:roles.exporter,exporterRegistry:ns.exporterRegistry},
      pairing:{...roles,governed:governed.governed},issuerX:identity.issuerX,issuerY:identity.issuerY};
    return {pairingId,blockNumber,identity,deployment,existing,mintKey,mint};
  }
  async function verifyMint({pairingId,identity,mint},hash){
    const {status}=await readProvisionReceipt(client,{step:mint.step,hash,verifyEffect:async({blockNumber})=>{
      const found=await readGoverned(client,identity,blockNumber);
      return found.state==='minted'&&found.pairingId===pairingId&&found.governed===mint.step.expected.governed;
    }});
    return {state:status==='success'?'minted':status,pairingId,hash};
  }
  async function verify(ctx,row,hash){
    const {status,settlement}=await readSettlement(client,{artifact,input:ctx.deployment,
      blockNumber:ctx.blockNumber,step:row.step,hash});
    if(row.hash)store.confirm(ctx.pairingId,hash,status==='success');
    return {state:status==='success'?'paired':status,pairingId:ctx.pairingId,hash,
      ...(status==='success'&&{settlement})};
  }
  return {
    async next(input){
      const ctx=await context(input);
      if(ctx.mint?.hash){
        const result=await verifyMint(ctx,ctx.mint.hash);
        if(result.state!=='minted')return result;
      }
      if(ctx.state==='wallet_review'){
        const mint=ctx.mint??store.save(ctx.mintKey,ctx.identity,await review(ctx.step,ctx.blockNumber));
        if(!isDeepStrictEqual(mint.identity,ctx.identity))throw Error('A different pairing is already in progress');
        return mint.hash?verifyMint({...ctx,mint},mint.hash):{state:'wallet_review',pairingId:ctx.pairingId,step:mint.step};
      }
      if(ctx.state)return ctx;
      const row=ctx.existing??store.save(ctx.pairingId,ctx.identity,await review(planSettlement(ctx.deployment,artifact)));
      if(!isDeepStrictEqual(row.identity,ctx.identity))throw Error('A different pairing is already in progress');
      if(row.hash)return verify(ctx,row,row.hash);
      return {state:'wallet_review',pairingId:ctx.pairingId,step:row.step};
    },
    async record(input){
      if(!isHash(input.hash??''))throw Error('Expected original settlement hash');
      const ctx=await context(input),hash=input.hash.toLowerCase(),row=ctx.existing;
      if(!row)throw Error('No reviewed settlement deployment');
      if(row.hash&&row.hash!==hash)throw Error('Resume with the original settlement hash');
      const result=await verify(ctx,row,hash);
      if(row.hash)return result;
      if(!['pending','paired'].includes(result.state))throw Error('Settlement hash is unavailable or does not match');
      store.attach(ctx.pairingId,hash);
      if(result.state==='paired')store.confirm(ctx.pairingId,hash,true);
      return result;
    },
    async recordMint(input){
      if(!isHash(input.hash??''))throw Error('Expected original mint hash');
      const ctx=await context(input),hash=input.hash.toLowerCase();
      if(!ctx.mint)throw Error('No reviewed mint');
      if(ctx.mint.hash&&ctx.mint.hash!==hash)throw Error('Resume with the original mint hash');
      const result=await verifyMint(ctx,hash);
      if(ctx.mint.hash)return result;
      if(!['pending','minted'].includes(result.state))throw Error('Mint hash is unavailable or does not match');
      store.attach(ctx.mintKey,hash);
      return result;
    }
  };
}

module.exports={openPairingStore,createPairingWorkflow};
