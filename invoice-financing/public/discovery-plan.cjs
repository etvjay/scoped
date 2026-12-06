const v=require('viem');
const {packetToBytes}=require('viem/ens');
const {ensName,endpointOnly}=require('./agent.cjs');
const {POINTER_KEY,ENDPOINT_KEY,UNIVERSAL_RESOLVER}=require('./chain.cjs');
const {ROOT,planExporterNamespace}=require('./namespace.cjs');
const {planDelegateRotation}=require('./provision.cjs');
const {reviewWalletStep}=require('./wallet-provision.cjs');
const abi=v.parseAbi(['function setText(bytes,string,string)','function setAddress(bytes,uint256,bytes)']);
const registryAbi=v.parseAbi(['function findOwner(string) view returns(address)',
  'function findTokenId(string) view returns(uint256)','function roles(uint256,address) view returns(uint256)']);

// Owner and resolver come from a pinned, verified ENS state read.
function planDiscoveryRecords({chainId,owner,signer,resolver,name,type,agentName,endpoint}){
  if(chainId!==11155111)throw Error('Expected Sepolia');
  const from=v.getAddress(signer),to=v.getAddress(resolver);
  if(from===v.zeroAddress||!v.isAddressEqual(from,owner)||to===v.zeroAddress){
    throw Error('Expected verified resolver and owner');
  }
  const canonical=ensName(name),dns=v.toHex(packetToBytes(canonical));
  const step=(stage,functionName,args,expected)=>({stage,chainId,from,to,value:0n,
    data:v.encodeFunctionData({abi,functionName,args}),expected:{name:canonical,...expected}});
  if(type==='exporter'){
    const agent=ensName(agentName);
    if(canonical===agent)throw Error('Expected persistent agent name');
    return [step('set_agent_pointer','setText',[dns,POINTER_KEY,agent],{record:POINTER_KEY,value:agent})];
  }
  if(type==='agent'){
    const url=endpointOnly(endpoint);
    return [
      step('set_agent_address','setAddress',[dns,60n,from],{coinType:60n,value:from}),
      step('set_agent_endpoint','setText',[dns,ENDPOINT_KEY,url],{record:ENDPOINT_KEY,value:url})
    ];
  }
  throw Error('Unknown discovery record type');
}

async function previewAppointment(client,{exporter,exporterLabel,agentName},{registrar,limits,
  readExporter=input=>planExporterNamespace(client,{...input,registrar}),
  review=step=>reviewWalletStep(client,{step,signer:exporter,limits})}){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const {number:blockNumber,timestamp}=await client.getBlock();
  if(typeof blockNumber!=='bigint'||typeof timestamp!=='bigint')throw Error('Expected pinned appointment block');
  const ns=await readExporter({exporter,exporterLabel,blockNumber});
  if(ns.state!=='registered')return {state:'onboarding_required'};
  const name=exporterLabel+'.'+ROOT.name,agent=ensName(agentName);
  if(name===agent)throw Error('Expected persistent agent name');
  const ensArgs={blockNumber,universalResolverAddress:UNIVERSAL_RESOLVER,strict:true};
  const next=await client.getEnsAddress({...ensArgs,name:agent,coinType:60n});
  if(!next||v.isAddressEqual(next,v.zeroAddress))throw Error('Could not resolve an agent signer');
  const endpoint=endpointOnly(await client.getEnsText({...ensArgs,name:agent,key:ENDPOINT_KEY}));
  const registry=ns.exporterRegistry, label='receivables',resource=BigInt(v.keccak256(v.stringToHex(label)));
  const read=(functionName,args)=>client.readContract({address:registry,abi:registryAbi,functionName,args,blockNumber});
  const [currentOwner,rootRoles,childRoles]=await Promise.all([
    read('findOwner',[label]),read('roles',[0n,next]),read('roles',[resource,next])
  ]);
  if(rootRoles!==0n||childRoles!==0n)throw Error('Agent must not have registry management roles');
  if(!v.isAddressEqual(currentOwner,next)){
    const tokenId=currentOwner===v.zeroAddress?undefined:await read('findTokenId',[label]);
    // The preview supplies the real wallet nonce after estimating only the next stage.
    const [stage]=planDelegateRotation({chainId:11155111,actor:exporter,exporter,registry,namespaceMatches:true,
      currentOwner,next,tokenId,nonce:0,now:Number(timestamp),expiresAt:Number(ns.expiresAt)});
    const {nonce:_,...step}=stage;
    return {state:'wallet_review',agent,signer:next,step:await review(step)};
  }
  const pointer=await client.getEnsText({...ensArgs,name,key:POINTER_KEY});
  if(pointer!==agent){
    const [step]=planDiscoveryRecords({chainId:11155111,owner:exporter,signer:exporter,
      resolver:ns.resolver,name,type:'exporter',agentName:agent});
    return {state:'wallet_review',agent,signer:next,step:await review(step)};
  }
  return {state:'appointed',agent,signer:next,endpoint,blockNumber};
}

module.exports={planDiscoveryRecords,previewAppointment};
