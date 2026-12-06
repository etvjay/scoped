const {readFileSync,writeFileSync}=require('node:fs');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {createSepoliaReader,UNIVERSAL_RESOLVER,ENDPOINT_KEY}=require('./chain.cjs');
const {ROOT,planExporterNamespace}=require('./namespace.cjs');
const {registrationDigest,createApprovedRegistrar}=require('./registrar-worker.cjs');
const {planDiscoveryRecords,previewAppointment}=require('./discovery-plan.cjs');
const {endpointOnly}=require('./agent.cjs');
const {planSettlement}=require('./settlement-plan.cjs');
const {planLenderPolicy,prepareLenderPolicyStep,readLenderPolicy}=require('./governed-policy.cjs');
const {planOwnFunding,WETH}=require('./funding.cjs');
const {completeGovernedAuthorization}=require('./close-authorization.cjs');
const {sendStagedBundle}=require('./release-execute.cjs');
const {createDemoIssuer}=require('./credential.cjs');
const artifact=require('../../out/TenantClose.sol/TenantClose.json');

const RPC='https://ethereum-sepolia-rpc.publicnode.com';
const TENDERLY='https://sepolia.gateway.tenderly.co';
const REGISTRAR_ENV='/root/.invoice-public-registrar/signer.env';
const WETH_ABI=v.parseAbi(['function balanceOf(address) view returns(uint256)']);
// Proven on the reference tenant: inner gas for the three governed policy ops.
const POLICY_INNER_GAS={configure_guard:12000000n,configure_roles:14000000n,approve_funding:3000000n};
// Reference outer gas, used only if a live estimate is refused by the provider.
const POLICY_REF_OUTER_GAS={configure_guard:9992710n,configure_roles:13305565n,approve_funding:1626259n};
const POLICY_MAX_FEE=1200000000n,POLICY_PRIORITY=1000000n;
// Operator overrides for fresh profiles whose funded wallets cannot cover
// the reference 1 gwei tip at 11M gas; announced before broadcast.
const policyMaxFee=()=>process.env.RELEASE_POLICY_MAX_FEE?BigInt(process.env.RELEASE_POLICY_MAX_FEE):POLICY_MAX_FEE;
const policyPriority=()=>process.env.RELEASE_POLICY_TIP?BigInt(process.env.RELEASE_POLICY_TIP):POLICY_PRIORITY;
const DEPOSIT_ABI=v.parseAbi(['function deposit() payable']);

function parseEnvFile(path){
  const env={};
  for(const line of readFileSync(path,'utf8').split('\n')){
    const m=line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if(m)env[m[1]]=m[2].trim();
  }
  return env;
}

function loadKeys(releaseDir){
  const keys=parseEnvFile(releaseDir+'/keys.env');
  const accounts=new Map();
  for(const [name,key] of Object.entries(keys)){
    if(!/^0x[0-9a-fA-F]{64}$/.test(key))throw Error('Bad key material for '+name);
    accounts.set(privateKeyToAccount(key).address.toLowerCase(),{name,key});
  }
  return {keys,accounts};
}

// Turn planner output (no gas fields) into reviewed envelopes with the same
// discipline as initial-bundle.cjs: plain-call estimates x1.2, pinned nonces,
// explicit fee caps, exact digests, per-signer cost accounting. The
// realistic requirement is gas x (base+tip) x 2 and must be pre-funded.
async function planBundledSteps(client,{steps,feeBudget,maxGasPerStep=30000000n,realisticMultiple=2n}){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const {maxFeePerGas,maxPriorityFeePerGas}=feeBudget;
  if(typeof maxFeePerGas!=='bigint'||typeof maxPriorityFeePerGas!=='bigint'||
    maxPriorityFeePerGas>maxFeePerGas)throw Error('Fee budget priority exceeds max fee');
  const block=await client.getBlock();
  if(block.baseFeePerGas+maxPriorityFeePerGas>maxFeePerGas)throw Error('Fee cap below current base fee');
  const totals=new Map(),out=[];
  for(const raw of steps){
    const from=v.getAddress(raw.from);
    let owner=totals.get(from);
    if(!owner){
      const [nonce,pending,balance]=await Promise.all([
        client.getTransactionCount({address:from,blockTag:'latest'}),
        client.getTransactionCount({address:from,blockTag:'pending'}),
        client.getBalance({address:from})]);
      if(nonce!==pending)throw Error('Unexpected pending nonce for '+from);
      owner={signer:from,balanceWei:balance,nextNonce:nonce,maxCostWei:0n,realisticWei:0n};
      totals.set(from,owner);
    }
    const estimate=await client.estimateGas({account:from,to:raw.to??undefined,
      data:raw.data,value:raw.value});
    const gas=(estimate*120n+99n)/100n;
    if(typeof gas!=='bigint'||gas<=0n||gas>maxGasPerStep)throw Error('Gas estimate outside cap for '+raw.stage);
    const step={...raw,to:raw.to??v.zeroAddress,chainId:11155111,from,nonce:owner.nextNonce++,gas,maxFeePerGas,maxPriorityFeePerGas,
      maxCost:gas*maxFeePerGas};
    step.digest=registrationDigest(step);
    owner.maxCostWei+=step.maxCost;
    owner.realisticWei+=gas*(block.baseFeePerGas+maxPriorityFeePerGas)*realisticMultiple;
    out.push(step);
  }
  const limits=Array.from(totals.values(),owner=>({...owner,
    requiredWei:owner.realisticWei,
    shortfallWei:owner.realisticWei>owner.balanceWei?owner.realisticWei-owner.balanceWei:0n}));
  return {chainId:11155111,blockNumber:block.number,steps:out,limits,
    ready:limits.every(x=>x.shortfallWei===0n)};
}

function namespaced(client,{registrar,exporter,exporterLabel,expiresAt,blockNumber}){
  return planExporterNamespace(client,{registrar:v.getAddress(registrar),exporter:v.getAddress(exporter),
    exporterLabel,expiresAt,blockNumber});
}

// PublicNode occasionally serves "header not found" for the newest blocks'
// state; pin a few blocks behind head for planning reads.
async function pinnedBlock(client){
  return (await client.getBlockNumber())-3n;
}

function agentEnvs(){
  const agents=[['agent-a',process.env.AGENT_A],['agent-b',process.env.AGENT_B]];
  for(const [label,wallet] of agents)
    if(!/^0x[0-9a-fA-F]{40}$/.test(wallet??''))throw Error('Set AGENT_'+label.toUpperCase()+' ('+label+')');
  return agents;
}

function agentRecordEndpoints(env){
  return Object.fromEntries([['agent-a','AGENT_A_MCP_URL'],['agent-b','AGENT_B_MCP_URL']].map(([label,key])=>{
    try{
      const url=endpointOnly(env[key]);
      if(url.includes('?'))throw Error('Query not allowed');
      return [label,url];
    }catch{
      throw Error(`Set ${key} to a verified public HTTPS MCP URL without credentials or query parameters`);
    }
  }));
}

// --- commands -------------------------------------------------------------
async function cmdRegister({client,releaseDir,labels}){
  // The worker simulates with eth_simulateV1 on the same client it sends
  // through; Tenderly's free gateway rate-limits that method, PublicNode
  // serves it for small fee-bearing calls from funded senders. PublicNode's
  // pending pool holds a stale nonce-0 registrar tx that can never mine (its
  // nonce is already on-chain), so pending counts must read on-chain state.
  const simClient=createSepoliaReader(TENDERLY);
  const workerClient=process.env.REGISTRAR_SIM_RPC?createSepoliaReader(process.env.REGISTRAR_SIM_RPC):simClient;
  if(workerClient!==simClient){
    const innerRaw=workerClient.getTransactionCount.bind(workerClient);
    const wrapped={...workerClient,getTransactionCount:async args=>
      args?.blockTag==='pending'?innerRaw({...args,blockTag:'latest'}):innerRaw(args)};
    Object.assign(workerClient,wrapped);
  }
  const registrarKey=parseEnvFile(REGISTRAR_ENV).INVOICE_REGISTRAR_KEY;
  if(!/^0x[0-9a-fA-F]{64}$/.test(registrarKey??''))throw Error('Bad registrar key material');
  const registrarAccount=privateKeyToAccount(registrarKey);
  const profile=JSON.parse(readFileSync(releaseDir+'/profile.json','utf8'));
  const expiresAt=Math.floor(Date.now()/1000)+90*86400;
  const agentMap=()=>Object.fromEntries(agentEnvs());
  const raws=[];
  for(const label of labels){
    const target=profile.paths.find(x=>x.exporterLabel===label)||{exporter:agentMap()[label]};
    if(!target?.exporter)throw Error('No profile entry for label '+label);
    const ns=await namespaced(client,{registrar:registrarAccount.address,
      exporter:target.exporter,exporterLabel:label,expiresAt,
      blockNumber:await pinnedBlock(client)});
    if(ns.state!=='registration')throw Error('Expected registration state for '+label+', got '+ns.state);
    raws.push({label,exporter:target.exporter,step:ns.steps[0]});
  }
  // Review the register envelopes exactly like every other staged write
  // (estimate x1.2, fee caps, digest) before handing them to the worker.
  const bundle=await planBundledSteps(client,{steps:raws.map(x=>x.step),
    feeBudget:{maxFeePerGas:2000000000n,maxPriorityFeePerGas:1000000n}});
  const results=[];
  for(const step of bundle.steps){
    const entry=raws.find(x=>x.step.data===step.data);
    if(!entry)throw Error('Unplanned registration step');
    const label=entry.label;
    const digest=registrationDigest(step);
    const store={pending:()=>({id:label,step}),beginRegistrar:()=>({started:true,hash:undefined})};
    const execute=createApprovedRegistrar({client:workerClient,store,key:registrarKey,
      registrar:registrarAccount.address,approved:[digest]});
    const outcome=await execute({input:{exporterLabel:entry.label,exporter:entry.exporter,
      registrar:registrarAccount.address,expiresAt},item:{id:label,step}});
    if(outcome.state!=='submitted')throw Error('Registration for '+entry.label+' did not submit: '+outcome.state);
    results.push({label:entry.label,digest,hash:outcome.hash});
  }
  return {labels:results};
}

async function bundledGroup({client,releaseDir,group,steps,feeBudget}){
  const bundle=await planBundledSteps(client,{steps,feeBudget});
  writeFileSync(releaseDir+'/stage-b-'+group+'.json',
    JSON.stringify(bundle,(_,x)=>typeof x==='bigint'?String(x):x,1),{mode:0o600});
  return bundle;
}

async function cmdPlan({client,releaseDir,group}){
  const profile=JSON.parse(readFileSync(releaseDir+'/profile.json','utf8'));
  const byo=profile.paths.find(x=>x.mode==='byo'),sbx=profile.paths.find(x=>x.mode==='sandbox');
  const expiresAt=Math.floor(Date.now()/1000)+90*86400;
  const feeBudget={maxFeePerGas:2000000000n,maxPriorityFeePerGas:1000000n};
  if(group==='agents'){
    const steps=[];
    for(const [label,wallet] of agentEnvs()){
      const ns=await namespaced(client,{registrar:profile.registrar,exporter:wallet,exporterLabel:label,expiresAt,blockNumber:await pinnedBlock(client)});
      if(ns.state!=='proxy_setup')throw Error(label+': expected proxy_setup, got '+ns.state);
      steps.push(...ns.steps);
    }
    return bundledGroup({client,releaseDir,group,steps,feeBudget});
  }
  if(group==='agent-records'){
    const endpoints=agentRecordEndpoints(process.env);
    const steps=[];
    for(const [label,wallet] of agentEnvs()){
      const ns=await namespaced(client,{registrar:profile.registrar,exporter:wallet,exporterLabel:label,expiresAt,blockNumber:await pinnedBlock(client)});
      if(ns.state!=='registered')throw Error(label+': not registered yet ('+ns.state+')');
      steps.push(...planDiscoveryRecords({chainId:11155111,owner:v.getAddress(wallet),signer:v.getAddress(wallet),
        resolver:ns.resolver,name:label+'.'+ROOT.name,type:'agent',
        endpoint:endpoints[label]}));
    }
    return bundledGroup({client,releaseDir,group,steps,feeBudget});
  }
  if(group==='delegate'){
    const steps=[];
    for(const path of profile.paths){
      const appointment=await previewAppointment(client,{exporter:path.exporter,
        exporterLabel:path.exporterLabel,agentName:'agent-a.'+ROOT.name},
        {registrar:profile.registrar,limits:{maxFeePerGas:feeBudget.maxFeePerGas,
          maxPriorityFeePerGas:feeBudget.maxPriorityFeePerGas,maxCost:20000000000000n},
          review:async step=>step});
      if(appointment.state!=='wallet_review'||appointment.step.stage!=='register_delegate')
        throw Error(path.mode+': expected delegate review, got '+appointment.state);
      steps.push({...appointment.step,value:0n});
    }
    return bundledGroup({client,releaseDir,group,steps,feeBudget});
  }
  if(group==='settlement'){
    const issuerKey=parseEnvFile(releaseDir+'/issuer.env').INVOICE_DEMO_ISSUER_KEY;
    if(!/^[0-9a-fA-F]{64}$/.test(issuerKey??''))throw Error('Bad demo issuer key material');
    const issuer=await createDemoIssuer(new Uint8Array(Buffer.from(issuerKey,'hex')));
    const governed={byo:process.env.RELEASE_BYO_GOVERNED,sandbox:process.env.RELEASE_SBX_GOVERNED};
    for(const [mode,address] of Object.entries(governed))
      if(!/^0x[0-9a-fA-F]{40}$/.test(address??''))throw Error('Set RELEASE_'+mode.toUpperCase()+'_GOVERNED');
    const steps=[];
    for(const path of profile.paths){
      const ns=await namespaced(client,{registrar:profile.registrar,exporter:path.exporter,
        exporterLabel:path.exporterLabel,expiresAt,blockNumber:await pinnedBlock(client)});
      if(ns.state!=='registered')throw Error(path.mode+': exporter not registered ('+ns.state+')');
      const pairing={chainId:11155111,exporter:path.exporter,governed:governed[path.mode],
        lenderOwner:path.lenderOwner};
      steps.push(planSettlement({namespace:{rootLabel:ROOT.label,rootOwner:ROOT.owner,appRegistry:ROOT.registry,
        exporterLabel:path.exporterLabel,
        exporterRegistry:ns.exporterRegistry,resolver:ns.resolver,exporterOwner:path.exporter},
        pairing,issuerX:issuer.publicKey.issuerX,issuerY:issuer.publicKey.issuerY},artifact));
    }
    return bundledGroup({client,releaseDir,group,steps,feeBudget:{...feeBudget,maxFeePerGas:20000000n}});
  }
  if(group==='funding'){
    const byoGoverned=process.env.RELEASE_BYO_GOVERNED,sbxGoverned=process.env.RELEASE_SBX_GOVERNED;
    for(const x of [byoGoverned,sbxGoverned])
      if(!/^0x[0-9a-fA-F]{40}$/.test(x??''))throw Error('Set governed addresses');
    const treasury=process.env.RELEASE_SBX_TREASURY;
    if(!/^0x[0-9a-fA-F]{40}$/.test(treasury??''))throw Error('Set RELEASE_SBX_TREASURY');
    // Own funding comes from the pairing's lender wallet, matching the
    // browser flow and planOwnFunding's lenderOwner parameter. The wrap
    // and transfer are planned separately: the transfer estimate reverts
    // against a pre-wrap state where the lender holds no WETH.
    const stage=process.env.RELEASE_FUNDING_STAGE??'wrap';
    const [byoWrap,byoTransfer]=planOwnFunding({chainId:11155111,lenderOwner:byo.lenderOwner,
      governed:byoGoverned,amount:100000000000000n});
    let steps;
    if(stage==='wrap')steps=[{...byoWrap,stage:'byo_wrap'},
      {stage:'treasury_wrap',from:treasury,to:WETH,value:300000000000000n,
        data:v.encodeFunctionData({abi:DEPOSIT_ABI,functionName:'deposit'})}];
    else if(stage==='transfer')steps=[{...byoTransfer,stage:'byo_transfer'}];
    else throw Error('Bad RELEASE_FUNDING_STAGE '+stage);
    return bundledGroup({client,releaseDir,group,steps,feeBudget});
  }
  throw Error('Unknown group '+group);
}

async function cmdSend({client,releaseDir,group}){
  const {keys}=loadKeys(releaseDir);
  const bundle=JSON.parse(readFileSync(releaseDir+'/stage-b-'+group+'.json','utf8'));
  return sendStagedBundle({client,steps:bundle.steps,keysEnv:keys,
    out:releaseDir+'/stage-b-'+group+'-receipts.json'});
}

async function cmdPolicy({client,releaseDir,mode}){
  const profile=JSON.parse(readFileSync(releaseDir+'/profile.json','utf8'));
  const path=profile.paths.find(x=>x.mode===mode);
  const governed=process.env[mode==='byo'?'RELEASE_BYO_GOVERNED':'RELEASE_SBX_GOVERNED'];
  const settlement=process.env[mode==='byo'?'RELEASE_BYO_SETTLEMENT':'RELEASE_SBX_SETTLEMENT'];
  for(const x of [governed,settlement])
    if(!/^0x[0-9a-fA-F]{40}$/.test(x??''))throw Error('Set '+mode+' governed/settlement');
  const {accounts}=loadKeys(releaseDir);
  const ownerKey=accounts.get(path.lenderOwner.toLowerCase());
  const broadcasterKey=accounts.get(path.broadcaster.toLowerCase());
  if(!ownerKey||!broadcasterKey)throw Error('Missing owner or broadcaster key for '+mode);
  const config={chainId:11155111,lenderOwner:path.lenderOwner,lenderAgent:path.lenderAgent,
    broadcaster:path.broadcaster,governed,settlement,amount:100000000000000n};
  const ops=planLenderPolicy(config);
  const results=[];
  for(const op of ops){
    const block=await client.getBlock();
    const deadline=BigInt(Math.floor(Date.now()/1000)+3600);
    const prepared=await prepareLenderPolicyStep(client,{config,stage:op.stage,
      blockNumber:block.number,innerGas:POLICY_INNER_GAS[op.stage],maxGasPrice:1000000000n,deadline});
    const signature=await privateKeyToAccount(ownerKey.key).signTypedData(prepared.typedData);
    const outer=await completeGovernedAuthorization(prepared,signature);
    const estimate=await client.estimateGas({account:outer.from,to:outer.to,data:outer.data}).catch(()=>null);
    const gas=(estimate??POLICY_REF_OUTER_GAS[op.stage]*115n/100n)*115n/100n;
    const nonce=await client.getTransactionCount({address:outer.from,blockTag:'pending'});
    const step={stage:op.stage,chainId:11155111,from:outer.from,to:outer.to,data:outer.data,value:0n,
      nonce:Number(nonce),gas,maxFeePerGas:policyMaxFee(),maxPriorityFeePerGas:policyPriority(),
      maxCost:gas*policyMaxFee()};
    step.digest=registrationDigest(step);
    // Sepolia now reverts plain transfers to empty accounts, so a freshly
    // created broadcaster cannot be topped up for gas. The governed op only
    // checks the owner's inner signature, so the outer sender may be any
    // funded operator wallet; RELEASE_POLICY_SENDER=owner selects it.
    const sender=process.env.RELEASE_POLICY_SENDER==='owner'?ownerKey:broadcasterKey;
    const sent=await sendStagedBundle({client,steps:[step],
      keysEnv:{[sender.name]:sender.key},
      out:releaseDir+'/stage-b-policy-'+mode+'-receipts.json'});
    results.push({stage:op.stage,...sent[0]});
  }
  const verified=await readLenderPolicy(client,config,await client.getBlockNumber());
  if(!verified)throw Error('Lender policy verification failed for '+mode);
  return {mode,ops:results,policyVerified:true};
}

async function readAgentRecords(client,name){
  const resolved=await client.getEnsAddress({name,coinType:60n,
    universalResolverAddress:UNIVERSAL_RESOLVER,strict:true}).catch(()=>null);
  const endpoint=await client.getEnsText({name,key:ENDPOINT_KEY,
    universalResolverAddress:UNIVERSAL_RESOLVER}).catch(()=>null);
  return {signer:resolved?v.getAddress(resolved):null,endpoint};
}

async function cmdVerify({client,releaseDir}){
  const profile=JSON.parse(readFileSync(releaseDir+'/profile.json','utf8'));
  const out={verifiedUtc:new Date().toISOString(),head:Number(await client.getBlockNumber())};
  const expiresAt=Math.floor(Date.now()/1000)+90*86400;
  const agents=agentEnvs();
  for(const path of profile.paths){
    const ns=await namespaced(client,{registrar:profile.registrar,exporter:path.exporter,
      exporterLabel:path.exporterLabel,expiresAt,blockNumber:await pinnedBlock(client)});
    const entry={namespaceState:ns.state,exporterRegistry:ns.exporterRegistry??null,
      resolver:ns.resolver??null,expiresAt:ns.expiresAt?Number(ns.expiresAt):null};
    if(ns.state==='registered'){
      for(const [agentLabel] of agents){
        const {signer,endpoint}=await readAgentRecords(client,agentLabel+'.'+ROOT.name);
        entry[agentLabel]=signer;
        entry[agentLabel+'Endpoint']=endpoint;
      }
      const appointment=await previewAppointment(client,{exporter:path.exporter,
        exporterLabel:path.exporterLabel,agentName:'agent-a.'+ROOT.name},
        {registrar:profile.registrar,limits:{maxFeePerGas:2000000000n,maxPriorityFeePerGas:1000000n,
          maxCost:20000000000000n},review:async step=>step});
      entry.appointmentState=appointment.state;
    }
    const governed=process.env[path.mode==='byo'?'RELEASE_BYO_GOVERNED':'RELEASE_SBX_GOVERNED'];
    if(/^0x[0-9a-fA-F]{40}$/.test(governed??''))
      entry.wethWei=String(await client.readContract({address:WETH,abi:WETH_ABI,
        functionName:'balanceOf',args:[v.getAddress(governed)]}));
    const treasury=path.mode==='sandbox'?process.env.RELEASE_SBX_TREASURY:null;
    if(/^0x[0-9a-fA-F]{40}$/.test(treasury??''))
      entry.treasuryWethWei=String(await client.readContract({address:WETH,abi:WETH_ABI,
        functionName:'balanceOf',args:[v.getAddress(treasury)]}));
    out[path.mode]=entry;
  }
  return out;
}

async function main(){
  const [,,command,releaseDir,...rest]=process.argv;
  if(!releaseDir)throw Error('Usage: release-stage-b.cjs <plan|send|register|policy|verify> <releaseDir> [args]');
  const client=createSepoliaReader(process.env.SEPOLIA_RPC_URL||RPC);
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  // PublicNode's pending pool holds a stale registrar tx whose nonce is
  // already mined; it can never be included, so pending counts must read
  // on-chain state for both planning and the registrar worker.
  const rawCount=client.getTransactionCount.bind(client);
  const planningClient={...client,getTransactionCount:async args=>
    args?.blockTag==='pending'?rawCount({...args,blockTag:'latest'}):rawCount(args)};
  const args=rest.filter(x=>!x.startsWith('--'));
  let result;
  if(command==='register')result=await cmdRegister({client:planningClient,releaseDir,labels:args.length?args:['acme','forge']});
  else if(command==='plan')result=await cmdPlan({client:planningClient,releaseDir,group:args[0]});
  else if(command==='send')result=await cmdSend({client:planningClient,releaseDir,group:args[0]});
  else if(command==='policy')result=await cmdPolicy({client:planningClient,releaseDir,mode:args[0]});
  else if(command==='verify')result=await cmdVerify({client:planningClient,releaseDir});
  else throw Error('Unknown command '+command);
  console.log(JSON.stringify(result,(_,x)=>typeof x==='bigint'?String(x):x,1));
}
if(require.main===module)main().catch(e=>{console.error('ERROR:',e.message);process.exit(1);});
module.exports={planBundledSteps,parseEnvFile,readAgentRecords,agentRecordEndpoints};
