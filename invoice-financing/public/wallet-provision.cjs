const v=require('viem');
const {normalize,namehash,packetToBytes}=require('viem/ens');
const FACTORY='0xDa70306C98E97eCe36F997a21368e53298572991';
const USER_REGISTRY='0x0822d199699f0a9D378617817a1439663234a126';
const RESOLVER='0x115eb53F0c60696633855F90b138178Fb40b2b2C';
const ADMIN='struct Grant { address account; uint256 roles; }';
const registryAbi=v.parseAbi([ADMIN,'function initialize(Grant[])']);
const resolverAbi=v.parseAbi([ADMIN,'function initialize(Grant[],bytes[])','function setAddress(bytes,uint256,bytes)']);
const factoryAbi=v.parseAbi(['function deployProxy(address,uint256,bytes) returns(address)']);
const resolverRoles=BigInt('0x'+'1'.repeat(64));
const label=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function planExporterProxies({chainId,exporter,namespace,exporterLabel}){
  if(chainId!==11155111)throw Error('Expected Sepolia');
  const from=v.getAddress(exporter);
  if(from===v.zeroAddress)throw Error('Invalid exporter');
  const [root,tld,...extra]=normalize(namespace).split('.');
  if(extra.length||tld!=='eth'||!label.test(root)||typeof exporterLabel!=='string'||!label.test(exporterLabel)){
    throw Error('Invalid exporter namespace');
  }
  const name=exporterLabel+'.'+root+'.eth';
  const record=v.encodeFunctionData({abi:resolverAbi,functionName:'setAddress',args:[v.toHex(packetToBytes(name)),60n,from]});
  function deployment(stage,implementation,abi,args){
    const salt=BigInt(v.keccak256(v.encodeAbiParameters(v.parseAbiParameters('string,bytes32,address'),
      ['invoice-financing:'+stage,namehash(name),from])));
    const initialization=v.encodeFunctionData({abi,functionName:'initialize',args});
    const data=v.encodeFunctionData({abi:factoryAbi,functionName:'deployProxy',args:[implementation,salt,initialization]});
    return {stage,chainId,from,to:FACTORY,value:0n,data,expected:{implementation,owner:from,name}};
  }
  return [
    deployment('deploy_exporter_registry',USER_REGISTRY,registryAbi,[[{account:from,roles:4097n}]]),
    deployment('deploy_exporter_resolver',RESOLVER,resolverAbi,[[{account:from,roles:resolverRoles}],[record]])
  ];
}

// Reprice and review one step at a time, after any dependency is mined.
async function reviewWalletStep(client,{step,signer,limits,simulate}){
  if(step.chainId!==11155111||await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const account=v.getAddress(signer);
  if(account===v.zeroAddress||!v.isAddressEqual(account,step.from))throw Error('Wrong wallet signer');
  const {maxFeePerGas,maxPriorityFeePerGas,maxCost:cap}=limits;
  if(![maxFeePerGas,maxPriorityFeePerGas,cap,step.value].every(n=>typeof n==='bigint'&&n>=0n)||
    !maxFeePerGas||!cap||maxPriorityFeePerGas>maxFeePerGas)throw Error('Invalid fee limits');
  const [nonce,pending,head]=await Promise.all([
    client.getTransactionCount({address:account,blockTag:'latest'}),
    client.getTransactionCount({address:account,blockTag:'pending'}),
    client.getBlock()
  ]);
  if(!Number.isSafeInteger(nonce)||nonce!==pending||(step.nonce!==undefined&&step.nonce!==nonce))throw Error('Unexpected pending nonce');
  if(typeof head.baseFeePerGas!=='bigint'||head.baseFeePerGas+maxPriorityFeePerGas>maxFeePerGas)throw Error('Fee cap below current base fee');
  const request={account,to:step.to,data:step.data,value:step.value};
  let gas;
  if(step.gasFloor!==undefined){
    gas=step.gasFloor;
    if(typeof gas!=='bigint'||gas<=0n)throw Error('Invalid wallet gas envelope');
  }else{
    const estimate=await client.estimateGas(request);
    if(estimate<=0n)throw Error('Invalid wallet gas estimate');
    gas=(estimate*120n+99n)/100n;
  }
  const maxCost=step.value+gas*maxFeePerGas;
  if(maxCost>cap)throw Error('Wallet cost exceeds approved limit');
  if(simulate)await simulate(step);
  else if(step.gasFloor!==undefined)await client.call(request);
  return {...step,nonce,gas,maxFeePerGas,maxPriorityFeePerGas,maxCost};
}

module.exports={planExporterProxies,reviewWalletStep};
