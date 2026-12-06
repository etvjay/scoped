const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {ROOT}=require('./namespace.cjs');
const abi=v.parseAbi(['function register(string,address,address,address,uint256,uint64) returns(uint256)']);
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();

function createRegistrarWorker({client,store,account,authorizeBroadcast}){
  if(typeof authorizeBroadcast!=='function')throw Error('Expected exact registrar broadcast approval provider');
  return async ({input,item})=>{
    const {step:s,id}=item,{exporterLabel:label,exporter,registrar,expiresAt}=input;
    const current=store.pending(label);
    if(!current||current.id!==id)throw Error('No matching reviewed onboarding step');
    if(current.hash)return {state:'unknown',hash:current.hash};
    const {step}=current;
    if(!s||s.data!==step.data||s.nonce!==step.nonce||step.stage!=='register_exporter'||step.chainId!==11155111||
      await client.getChainId()!==11155111||!same(step.to,ROOT.registry)||!same(step.from,account.address)||
      !same(step.from,registrar)||step.value!==0n||!Number.isSafeInteger(step.nonce)||step.nonce<0||
      typeof step.gas!=='bigint'||step.gas<=0n||typeof step.maxFeePerGas!=='bigint'||step.maxFeePerGas<=0n||
      typeof step.maxPriorityFeePerGas!=='bigint'||step.maxPriorityFeePerGas<0n||
      step.maxPriorityFeePerGas>step.maxFeePerGas||step.gas*step.maxFeePerGas!==step.maxCost){
      throw Error('Registration outside registrar scope');
    }
    const {args}=v.decodeFunctionData({abi,data:step.data});
    if(args[0]!==label||!same(args[1],exporter)||!same(args[1],step.expected.owner)||
      !same(args[2],step.expected.registry)||!same(args[3],step.expected.resolver)||args[4]!==0n||
      !Number.isSafeInteger(expiresAt)||args[5]!==BigInt(expiresAt))throw Error('Registration outside registrar scope');
    if(await authorizeBroadcast({step,input})!==true)throw Error('Exact registrar broadcast approval required');
    const {from,to,data,gas,maxFeePerGas,maxPriorityFeePerGas,nonce,chainId}=step;
    const nonces=await Promise.all(['latest','pending'].map(blockTag=>client.getTransactionCount({address:from,blockTag})));
    if(nonces.some(n=>n!==nonce))throw Error('Registrar nonce changed');
    const call={type:'0x2',from,to,input:data,value:'0x0',...Object.fromEntries(
      Object.entries({gas,maxFeePerGas,maxPriorityFeePerGas,nonce}).map(([k,value])=>[k,v.toHex(BigInt(value))]))};
    const result=await client.request({method:'eth_simulateV1',params:[{validation:true,blockStateCalls:[{calls:[call]}]},'latest']});
    const preview=result?.[0]?.calls?.[0];
    if(preview?.status!=='0x1'||BigInt(preview.gasUsed)>gas)throw Error('Exact registrar simulation failed');
    const raw=await account.signTransaction({type:'eip1559',to,data,value:0n,gas,maxFeePerGas,maxPriorityFeePerGas,nonce,chainId});
    const tx=v.parseTransaction(raw);
    if(!same(await v.recoverTransactionAddress({serializedTransaction:raw}),from)||tx.type!=='eip1559'||
      !same(tx.to,to)||!same(tx.data,data)||(tx.value??0n)!==0n||tx.chainId!==chainId||tx.nonce!==nonce||
      tx.gas!==gas||tx.maxFeePerGas!==maxFeePerGas||tx.maxPriorityFeePerGas!==maxPriorityFeePerGas||tx.accessList?.length){
      throw Error('Signed registration differs from reviewed envelope');
    }
    const hash=v.keccak256(raw);
    const attempt=store.beginRegistrar(label,id,from.toLowerCase(),nonce,hash);
    if(!attempt.started)return {state:'unknown',hash:attempt.hash};
    try{
      if(same(await client.sendRawTransaction({serializedTransaction:raw}),hash))return {state:'submitted',hash};
    }catch{/* Recover the original hash even if the RPC did not acknowledge it. */}
    return {state:'unknown',hash};
  };
}

const envelope=v.parseAbiParameters('string,uint256,address,address,bytes32,uint256,uint256,uint256,uint256,uint256,uint256');
function registrationDigest(step){
  return v.keccak256(v.encodeAbiParameters(envelope,[step.stage,BigInt(step.chainId),step.from,step.to,
    v.keccak256(step.data),step.value,BigInt(step.nonce),step.gas,step.maxFeePerGas,step.maxPriorityFeePerGas,step.maxCost]));
}

function createApprovedRegistrar({client,store,key,registrar,approved=[]}){
  if(typeof key!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(key))throw Error('Invalid registrar signer key');
  const account=privateKeyToAccount(key);
  if(!same(account.address,registrar))throw Error('Configured key is not the registrar signer');
  if(!Array.isArray(approved)||!approved.every(x=>typeof x==='string'&&v.isHash(x)))throw Error('Invalid registrar approval digest');
  const exact=new Set(approved.map(x=>x.toLowerCase()));
  const execute=createRegistrarWorker({client,store,account,authorizeBroadcast:({step})=>exact.has(registrationDigest(step))});
  return async details=>{
    const {item}=details;
    const digest=registrationDigest(item.step);
    if(!exact.has(digest))return {state:'approval_required',previewId:item.id,step:item.step,digest};
    return execute(details);
  };
}

module.exports={createRegistrarWorker,createApprovedRegistrar,registrationDigest};
