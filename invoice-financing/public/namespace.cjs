const v=require('viem');
const {sepolia}=require('viem/chains');
const {ETH_REGISTRY,planExporterRegistration,readProvisionReceipt}=require('./provision.cjs');
const {UNIVERSAL_RESOLVER}=require('./chain.cjs');
const {planExporterProxies,reviewWalletStep}=require('./wallet-provision.cjs');

const ROOT=Object.freeze({
  label:'invoice-financing-sandbox',
  name:'invoice-financing-sandbox.eth',
  owner:'0x687428a6fC5dCfE76eE602373b4960035fe2D8e3',
  registry:'0x31Afe028210b32cc40E3cd77E252bd345d0b1864',
  resolver:'0x2Ad7eD7AfA3162b93C0c4A0110ae56a2d1a6f6A4'
});
const abi=v.parseAbi([
  'function findOwner(string) view returns(address)',
  'function getSubregistry(string) view returns(address)',
  'function getResolver(string) view returns(address)',
  'function findExpiry(string) view returns(uint64)',
  'function roles(uint256,address) view returns(uint256)',
  'function predictProxyAddress(address,uint256) view returns(address)',
  'function deployProxy(address,uint256,bytes) returns(address)',
  'function grantRootRoles(uint256,address) returns(bool)'
]);
const equal=(a,b)=>v.isAddress(a??'')&&v.isAddressEqual(a,b);
const implementationSlot='0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

// This client must disable CCIP Read. All evidence comes from the same block.
async function readNamespace(client,blockNumber){
  if(await client.getChainId()!==sepolia.id)throw Error('Expected Sepolia');
  const block=await client.getBlock(blockNumber===undefined?{}:{blockNumber});
  if(typeof block.number!=='bigint'||(blockNumber!==undefined&&block.number!==blockNumber)||
    !v.isHash(block.hash??'')||typeof block.timestamp!=='bigint')throw Error('Unpinned namespace block');
  const [owner,registry,resolver,expiresAt,forward]=await Promise.all([
    ...['findOwner','getSubregistry','getResolver','findExpiry'].map(functionName=>
      client.readContract({address:ETH_REGISTRY,abi,functionName,args:[ROOT.label],blockNumber:block.number})),
    client.getEnsAddress({name:ROOT.name,coinType:60n,universalResolverAddress:UNIVERSAL_RESOLVER,
      blockNumber:block.number,strict:true})
  ]);
  if(!equal(owner,ROOT.owner)||!equal(registry,ROOT.registry)||!equal(resolver,ROOT.resolver)||
    !equal(forward,ROOT.owner)||typeof expiresAt!=='bigint'||expiresAt<=block.timestamp){
    throw Error('Public namespace binding, expiry or forward resolution changed');
  }
  return {...ROOT,expiresAt,blockNumber:block.number,blockHash:block.hash,timestamp:block.timestamp};
}

function separateRegistrar(registrar){
  const account=v.getAddress(registrar);
  if(account===ROOT.owner||account===v.zeroAddress)throw Error('Use a separate nonzero registrar');
  return account;
}

async function planNamespaceRegistrar(client,{registrar,blockNumber}){
  const account=separateRegistrar(registrar);
  const namespace=await readNamespace(client,blockNumber);
  const roles=await client.readContract({address:namespace.registry,abi,functionName:'roles',
    args:[0n,account],blockNumber:namespace.blockNumber});
  if(roles!==0n&&roles!==1n)throw Error('Unsafe registrar root roles');
  const step=roles===1n?null:{
    stage:'grant_namespace_registrar',chainId:sepolia.id,from:namespace.owner,to:namespace.registry,value:0n,
    data:v.encodeFunctionData({abi,functionName:'grantRootRoles',args:[1n,account]}),
    expected:{registrar:account,rootRoles:1n}
  };
  return {namespace,step};
}

async function planExporterNamespace(client,{registrar,exporter,exporterLabel,expiresAt,blockNumber}){
  const account=separateRegistrar(registrar), wallet=v.getAddress(exporter);
  if(wallet===account)throw Error('Use a separate exporter wallet');
  const proxies=planExporterProxies({chainId:sepolia.id,exporter:wallet,namespace:ROOT.name,exporterLabel});
  const {namespace,step}=await planNamespaceRegistrar(client,{registrar:account,blockNumber});
  if(step)return {namespace,state:'registrar_unavailable',step:null};
  const at=namespace.blockNumber;
  const read=(address,functionName,args=[])=>client.readContract({address,abi,functionName,args,blockNumber:at});
  const [existingOwner,existingRegistry,existingResolver]=await Promise.all(
    ['findOwner','getSubregistry','getResolver'].map(k=>read(namespace.registry,k,[exporterLabel])));
  const empty=[existingOwner,existingRegistry,existingResolver].every(a=>equal(a,v.zeroAddress));
  if(!empty&&!equal(existingOwner,wallet))throw Error('Exporter label occupied');
  const predicted=await Promise.all(proxies.map(async proxy=>{
    const {args:[,salt]}=v.decodeFunctionData({abi,data:proxy.data});
    const address=await read(proxy.to,'predictProxyAddress',[wallet,salt]);
    if(!v.isAddress(address)||equal(address,v.zeroAddress))throw Error('Invalid ENS factory prediction');
    return {...proxy,expected:{...proxy.expected,address}};
  }));
  const [child,resolver]=predicted.map(x=>x.expected.address);
  if(equal(child,resolver))throw Error('Conflicting ENS factory predictions');
  if(!empty&&(!equal(existingRegistry,child)||!equal(existingResolver,resolver))){
    throw Error('Exporter label occupied by different bindings');
  }
  const missing=await Promise.all(predicted.map(async proxy=>{
    const {address,implementation}=proxy.expected;
    const code=await client.getCode({address,blockNumber:at});
    if(!code||code==='0x')return proxy;
    const word=await client.getStorageAt({address,slot:implementationSlot,blockNumber:at});
    if(!word||!equal('0x'+word.slice(-40),implementation))throw Error('Unexpected exporter proxy implementation');
    return null;
  }));
  if(missing.some(Boolean)){
    if(!empty)throw Error('Registered exporter is missing a pinned proxy');
    return {namespace,state:'proxy_setup',steps:missing.filter(Boolean)};
  }
  const labelId=BigInt(v.keccak256(v.stringToHex(exporterLabel)));
  const [exporterRegistryRoles,registrarRootRoles,registrarChildRoles]=await Promise.all([
    read(child,'roles',[0n,wallet]),read(child,'roles',[0n,account]),
    read(namespace.registry,'roles',[labelId,account])
  ]);
  if(registrarRootRoles!==0n||registrarChildRoles!==0n||(exporterRegistryRoles&4097n)!==4097n){
    throw Error('Unsafe exporter namespace permissions');
  }
  if(!empty){
    const [expiry,forward]=await Promise.all([
      read(namespace.registry,'findExpiry',[exporterLabel]),
      client.getEnsAddress({name:predicted[0].expected.name,coinType:60n,universalResolverAddress:UNIVERSAL_RESOLVER,
        blockNumber:at,strict:true})
    ]);
    if(typeof expiry!=='bigint'||expiry<=namespace.timestamp||!equal(forward,wallet)){
      throw Error('Exporter expiry or forward resolution mismatch');
    }
    return {namespace,state:'registered',steps:[],exporterRegistry:child,resolver,expiresAt:expiry};
  }
  if(!Number.isSafeInteger(expiresAt)||BigInt(expiresAt)<=namespace.timestamp||
    BigInt(expiresAt)>namespace.expiresAt)throw Error('Invalid exporter expiry');
  const [nonce,pending]=await Promise.all([
    client.getTransactionCount({address:account,blockNumber:at}),
    client.getTransactionCount({address:account,blockTag:'pending'})
  ]);
  if(nonce!==pending)throw Error('Unexpected pending registrar nonce');
  const steps=planExporterRegistration({chainId:sepolia.id,appRegistry:namespace.registry,
    expectedAppRegistry:ROOT.registry,rootOwner:namespace.owner,expectedRootOwner:ROOT.owner,
    rootExpiresAt:Number(namespace.expiresAt),exporter:wallet,exporterLabel,registrar:account,
    exporterRegistry:child,resolver,nonce,now:Number(namespace.timestamp),expiresAt,
    registrarRoles:1n,registrarChildRoles,exporterRegistryRoles,existingOwner,existingRegistry});
  return {namespace,state:'registration',steps};
}

// Call only with the original persisted wallet preview, never a client-provided step.
async function readExporterReceipt(client,{step,hash,input}){
  const {registrar,exporter,exporterLabel}=input;
  const account=separateRegistrar(registrar),wallet=v.getAddress(exporter);
  const proxies=planExporterProxies({chainId:sepolia.id,exporter:wallet,namespace:ROOT.name,exporterLabel});
  const proxy=proxies.find(x=>x.stage===step.stage);
  if(!proxy&&step.stage!=='register_exporter')throw Error('Unknown exporter provisioning stage');
  return readProvisionReceipt(client,{step,hash,verifyEffect:async({blockNumber})=>{
    const namespace=await readNamespace(client,blockNumber);
    const read=(address,functionName,args)=>client.readContract({address,abi,functionName,args,blockNumber});
    async function verifyProxy(deployment){
      const {args:[,salt]}=v.decodeFunctionData({abi,data:deployment.data});
      const address=await read(deployment.to,'predictProxyAddress',[wallet,salt]);
      if(!v.isAddress(address)||equal(address,v.zeroAddress))return null;
      const [code,word]=await Promise.all([client.getCode({address,blockNumber}),
        client.getStorageAt({address,slot:implementationSlot,blockNumber})]);
      return code&&code!=='0x'&&word&&equal('0x'+word.slice(-40),deployment.expected.implementation)?address:null;
    }
    if(proxy){
      return equal(step.from,wallet)&&equal(step.to,proxy.to)&&step.data===proxy.data&&
        equal(await verifyProxy(proxy),step.expected.address);
    }
    const [child,resolver]=await Promise.all(proxies.map(verifyProxy));
    if(!child||!resolver||!equal(step.from,account)||!equal(step.to,namespace.registry))return false;
    const [owner,boundChild,boundResolver,expiry,forward,rootRoles,childRoles,exporterRoles,grant]=await Promise.all([
      ...['findOwner','getSubregistry','getResolver','findExpiry'].map(k=>read(namespace.registry,k,[exporterLabel])),
      client.getEnsAddress({name:proxies[0].expected.name,coinType:60n,
        universalResolverAddress:UNIVERSAL_RESOLVER,blockNumber,strict:true}),
      read(child,'roles',[0n,account]),
      read(namespace.registry,'roles',[BigInt(v.keccak256(v.stringToHex(exporterLabel))),account]),
      read(child,'roles',[0n,wallet]),read(namespace.registry,'roles',[0n,account])
    ]);
    return equal(owner,wallet)&&equal(boundChild,child)&&equal(boundResolver,resolver)&&equal(forward,wallet)&&
      Number.isSafeInteger(input.expiresAt)&&expiry===BigInt(input.expiresAt)&&expiry>namespace.timestamp&&
      expiry<=namespace.expiresAt&&rootRoles===0n&&childRoles===0n&&(exporterRoles&4097n)===4097n&&grant===1n;
  }});
}

async function main(){
  const registrar=process.argv[2],rpc=process.env.SEPOLIA_RPC_URL;
  if(process.argv.length!==3||!rpc||new URL(rpc).protocol!=='https:'){
    throw Error('Usage: set HTTPS SEPOLIA_RPC_URL and pass a separate registrar address');
  }
  const client=v.createPublicClient({chain:sepolia,ccipRead:false,transport:v.http(rpc,{retryCount:0,timeout:12000})});
  const {namespace,step}=await planNamespaceRegistrar(client,{registrar});
  const reviewed=step?await reviewWalletStep(client,{step,signer:namespace.owner,
    limits:{maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:100000000000000n}}):null;
  console.log(JSON.stringify({utc:new Date().toISOString(),namespace,step:reviewed},
    (_,value)=>typeof value==='bigint'?String(value):value,2));
}

if(require.main===module)main().catch(error=>{
  console.error(error.shortMessage||error.message);
  process.exitCode=1;
});
module.exports={ROOT,readNamespace,planNamespaceRegistrar,planExporterNamespace,readExporterReceipt};
