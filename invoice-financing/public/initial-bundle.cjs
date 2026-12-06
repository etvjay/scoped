const v=require('viem');
const {readFileSync}=require('node:fs');
const {isAbsolute}=require('node:path');
const {createSepoliaReader}=require('./chain.cjs');
const {ROOT,planExporterNamespace}=require('./namespace.cjs');
const {readGovernedPair,simulateGovernedMint}=require('./governed-provision.cjs');
const {registrationDigest:writeEnvelopeDigest}=require('./registrar-worker.cjs');

const roles=['exporter','lenderOwner','lenderAgent','broadcaster','recovery'];
const dataAddress=v.parseAbiParameters('address');
const maxFeePerGas=2000000000n,maxPriorityFeePerGas=1000000n;
// Governed mints verify a large ParticleCS proof (~77M gas historically), so
// they keep the 100M gas floor but under a much tighter fee cap: worst case
// 0.002 ETH instead of 0.2, while staying ~185x above Sepolia base fees.
const mintMaxFeePerGas=20000000n,mintMaxPriorityFeePerGas=1000000n;

// Build the first independently simulatable stages only. No registration,
// policy, treasury or payout transaction may be inferred from this preview.
async function planInitialBundle(client,{registrar,paths},{
  readExporter=planExporterNamespace,readGoverned=readGovernedPair,simClient}={}){
  if(simClient&&await simClient.getChainId()!==11155111)throw Error('Expected Sepolia');
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  registrar=v.getAddress(registrar);
  if(!Array.isArray(paths)||paths.length!==2||!['byo','sandbox'].every(mode=>paths.some(x=>x.mode===mode))){
    throw Error('Expected one BYO and one sandbox path');
  }
  const profiles=paths.map(path=>{
    const keys=Object.fromEntries(roles.map(key=>[key,v.getAddress(path[key])]));
    return {chainId:11155111,mode:path.mode,exporterLabel:path.exporterLabel,...keys};
  });
  const accounts=profiles.map(profile=>new Set(roles.map(key=>profile[key])));
  if(profiles[0].exporterLabel===profiles[1].exporterLabel||[...accounts[0]].some(x=>accounts[1].has(x))||
    profiles.some(profile=>Object.values(profile).includes(registrar)||Object.values(profile).includes(ROOT.owner)||
      Object.values(profile).includes(v.zeroAddress)||['lenderAgent','broadcaster','recovery'].some(key=>profile[key]===profile.exporter)||
      profile.mode==='sandbox'&&profile.exporter===profile.lenderOwner))throw Error('Expected isolated fresh actor profiles');
  const {number:blockNumber,hash:blockHash,baseFeePerGas}=await client.getBlock();
  if(typeof blockNumber!=='bigint'||!v.isHash(blockHash??'')||typeof baseFeePerGas!=='bigint'||
    baseFeePerGas+mintMaxPriorityFeePerGas>mintMaxFeePerGas)throw Error('Invalid Sepolia bundle block or fee cap');
  const totals=new Map(),steps=[];
  async function add(mode,step){
    if(step.chainId!==11155111||step.value!==0n)throw Error('Unexpected initial write');
    const address=step.from;
    let owner=totals.get(address);
    if(!owner){
      const [nonce,pending,balance]=await Promise.all([
        client.getTransactionCount({address,blockNumber}),client.getTransactionCount({address,blockTag:'pending'}),
        client.getBalance({address,blockNumber})
      ]);
      if(!Number.isSafeInteger(nonce)||nonce<0||nonce!==pending)throw Error('Unexpected pending nonce');
      owner={signer:address,balanceWei:balance,nextNonce:nonce,maxCostWei:0n};
      totals.set(address,owner);
    }
    const request={account:address,to:step.to,data:step.data,value:step.value,blockNumber};
    let gas=step.gasFloor;
    if(gas===undefined){
      const estimate=await client.estimateGas(request);
      gas=(estimate*120n+99n)/100n;
    }
    if(typeof gas!=='bigint'||gas<=0n||gas>100000000n)throw Error('Invalid initial transaction gas cap');
    const fees=step.gasFloor!==undefined
      ?{maxFeePerGas:mintMaxFeePerGas,maxPriorityFeePerGas:mintMaxPriorityFeePerGas}
      :{maxFeePerGas,maxPriorityFeePerGas};
    const reviewed={...step,gas,nonce:owner.nextNonce++,maxCost:gas*fees.maxFeePerGas,...fees};
    // Plain calls only: providers enforce fee-bearing eth_call balance
    // inconsistently. Some also cap heavy executions, so a separate Sepolia
    // simulation reader is allowed; a failed simulation still blocks staging.
    const simulatedVia=simClient?'separate':'primary';
    const observed=step.stage==='mint_governed'
      ?await simulateGovernedMint(client,{step,blockNumber,simulationClient:simClient})
      :v.decodeAbiParameters(dataAddress,(await (simClient??client).call(request)).data)[0];
    if(!v.isAddressEqual(observed,step.expected.governed??step.expected.address))throw Error('Deploy simulation prediction mismatch');
    owner.maxCostWei+=reviewed.maxCost;
    steps.push({mode,...reviewed,calldataDigest:v.keccak256(step.data),digest:writeEnvelopeDigest(reviewed),simulatedVia});
  }
  for(const profile of profiles){
    const ns=await readExporter(client,{exporter:profile.exporter,exporterLabel:profile.exporterLabel,registrar,blockNumber});
    const pair=await readGoverned(client,profile,blockNumber);
    if(ns.state!=='proxy_setup'||ns.steps.length!==2||pair.state!=='mint_required')throw Error('Expected two fresh initial paths');
    for(const step of [...ns.steps,pair.step])await add(profile.mode,step);
  }
  const limits=Array.from(totals.values(),({nextNonce:_,...owner})=>({...owner,
    gasShortfallWei:owner.maxCostWei>owner.balanceWei?owner.maxCostWei-owner.balanceWei:0n}));
  return {network:'Sepolia',chainId:11155111,blockNumber,blockHash,steps,limits,
    ready:limits.every(x=>x.gasShortfallWei===0n)};
}

async function main(){
  const [, , file,...extra]=process.argv;
  const rpc=process.env.SEPOLIA_RPC_URL,simRpc=process.env.SEPOLIA_SIM_RPC_URL;
  if(extra.length||!isAbsolute(file??'')||!rpc||new URL(rpc).protocol!=='https:')throw Error('Expected HTTPS RPC and absolute profile path');
  if(simRpc!==undefined&&new URL(simRpc).protocol!=='https:')throw Error('Expected an HTTPS simulation RPC');
  const config=JSON.parse(readFileSync(file,'utf8'));
  const result=await planInitialBundle(createSepoliaReader(rpc),config,
    simRpc?{simClient:createSepoliaReader(simRpc)}:{});
  console.log(JSON.stringify(result,(_,x)=>typeof x==='bigint'?String(x):x,2));
}
if(require.main===module)main().catch(error=>{console.error(error.shortMessage||error.message);process.exitCode=1;});
module.exports={planInitialBundle};
