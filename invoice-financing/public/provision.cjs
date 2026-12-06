const {getAddress,zeroAddress,isHash,parseAbi,encodeFunctionData}=require('viem');

const ETH_REGISTRY='0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4';
const APP_REGISTRY='0x785cE4B25caEFd4330a3858eda307C95EaA22aE1';
const registry=parseAbi([
  'function register(string,address,address,address,uint256,uint64) returns(uint256)',
  'function unregister(uint256)'
]);
function address(value){
  const result=getAddress(value);
  if(result===zeroAddress)throw Error('Zero address');
  return result;
}
function validate({chainId,nonce,now,expiresAt}){
  if(chainId!==11155111)throw Error('Expected Sepolia');
  if(![nonce,now,expiresAt].every(Number.isSafeInteger)||nonce<0||now<0||expiresAt<=now)throw Error('Invalid nonce or expiry');
}
function step(stage,from,to,nonce,functionName,args,expected){
  return {stage,chainId:11155111,from,to,nonce,value:0n,data:encodeFunctionData({abi:registry,functionName,args}),expected};
}

// Only use snapshots from a trusted, pinned-block chain reader. This does not sign or send.
function planExporterRegistration(p){
  validate(p);
  const app=address(p.appRegistry), exporter=address(p.exporter), registrar=address(p.registrar);
  const child=address(p.exporterRegistry), resolver=address(p.resolver);
  if(app!==address(p.expectedAppRegistry)||app===ETH_REGISTRY||address(p.rootOwner)!==address(p.expectedRootOwner)){
    throw Error('Unexpected root namespace binding');
  }
  if(!Number.isSafeInteger(p.rootExpiresAt)||p.expiresAt>p.rootExpiresAt)throw Error('Exporter expiry exceeds parent');
  if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p.exporterLabel))throw Error('Invalid exporter label');
  if(registrar===exporter||child===app||p.registrarRoles!==1n||p.registrarChildRoles!==0n||
    (p.exporterRegistryRoles&4097n)!==4097n)throw Error('Unsafe registrar or exporter permissions');
  if(getAddress(p.existingOwner)===exporter&&getAddress(p.existingRegistry)===child)return [];
  if(getAddress(p.existingOwner)!==zeroAddress||getAddress(p.existingRegistry)!==zeroAddress)throw Error('Exporter label occupied');
  return [step('register_exporter',registrar,app,p.nonce,'register',
    [p.exporterLabel,exporter,child,resolver,0n,BigInt(p.expiresAt)],{owner:exporter,registry:child,resolver})];
}

function planDelegateRotation(p){
  validate(p);
  const exporter=address(p.exporter), next=address(p.next), child=address(p.registry), current=getAddress(p.currentOwner);
  if(address(p.actor)!==exporter||p.namespaceMatches!==true)throw Error('Expected authorized exporter and verified namespace');
  if(current===next)return [];
  const steps=[];
  if(current!==zeroAddress){
    if(typeof p.tokenId!=='bigint'||p.tokenId<=0n||!Number.isSafeInteger(p.nonce+1))throw Error('Invalid current delegate token or nonce');
    steps.push(step('unregister_delegate',exporter,child,p.nonce,'unregister',[p.tokenId],{owner:zeroAddress}));
  }
  steps.push(step('register_delegate',exporter,child,p.nonce+steps.length,'register',
    ['receivables',next,zeroAddress,zeroAddress,0n,BigInt(p.expiresAt)],{owner:next}));
  return steps;
}

const sameTarget=(a,b)=>(a??'').toLowerCase()===(b??'').toLowerCase();

async function readProvisionReceipt(client,{step,hash,verifyEffect}){
  if(step.chainId!==11155111||await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  if(!isHash(hash)||typeof verifyEffect!=='function')throw Error('Expected original hash and effect verifier');
  const result={stage:step.stage,hash};
  try{
    const [tx,receipt]=await Promise.all([client.getTransaction({hash}),client.getTransactionReceipt({hash})]);
    if(receipt.transactionHash.toLowerCase()!==hash.toLowerCase()||tx.hash.toLowerCase()!==hash.toLowerCase()||
      tx.blockHash!==receipt.blockHash||receipt.status!=='success'||!sameTarget(tx.from,step.from)||
      !sameTarget(tx.to,step.to)||!sameTarget(receipt.from,step.from)||!sameTarget(receipt.to,step.to)||
      typeof tx.input!=='string'||!sameTarget(tx.input,step.data)||
      tx.value!==step.value||tx.nonce!==step.nonce)return {...result,status:'blocked'};
    for(const key of ['gas','maxFeePerGas','maxPriorityFeePerGas']){
      if(step[key]!==undefined&&tx[key]!==step[key])return {...result,status:'blocked'};
    }
    const blockNumber=receipt.blockNumber;
    const [head,block]=await Promise.all([client.getBlockNumber(),client.getBlock({blockNumber})]);
    if(head<blockNumber+1n||block.hash!==receipt.blockHash)return {...result,status:'pending'};
    const effectVerified=await verifyEffect({client,step,receipt,blockNumber})===true;
    return {...result,status:effectVerified?'success':'blocked',from:tx.from,to:tx.to,data:step.data,
      nonce:tx.nonce,value:tx.value,blockNumber,effectVerified};
  }catch{return {...result,status:'unknown'};}
}

function reconcileProvision({steps,receipts}){
  const blocked={state:'blocked'};
  const completed=new Set();
  for (const [i,r] of receipts.entries()){
    const s=steps[i];
    if(!s||r.stage!==s.stage)return blocked;
    if(r.status==='unknown'||r.status==='pending')return {state:'unverified',stage:s.stage};
    if(r.status!=='success'||!isHash(r.hash)||completed.has(r.hash.toLowerCase())||
      !r.from||!sameTarget(r.from,s.from)||!sameTarget(r.to,s.to)||
      r.data!==s.data||r.nonce!==s.nonce||r.value!==s.value||r.effectVerified!==true)return blocked;
    completed.add(r.hash.toLowerCase());
  }
  return receipts.length===steps.length?{state:'complete'}:{state:'ready',next:steps[receipts.length]};
}

module.exports={ETH_REGISTRY,APP_REGISTRY,planExporterRegistration,planDelegateRotation,reconcileProvision,readProvisionReceipt};
