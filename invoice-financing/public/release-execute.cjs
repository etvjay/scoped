const {readFileSync,writeFileSync}=require('node:fs');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {registrationDigest}=require('./registrar-worker.cjs');

// Release-run execution helpers. Envelopes come only from the staged, approved
// bundle; every send records its outcome and is never blindly retried.
const same=(a,b)=>(a??'').toLowerCase()===(b??'').toLowerCase();

async function fundWallets({client,from,transfers,fee={maxFeePerGas:3000000000n,maxPriorityFeePerGas:1500000n},confirmations=2}){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const results=[];
  for(const {address,amountWei} of transfers){
    const to=v.getAddress(address);
    if(to===v.zeroAddress)throw Error('Refusing transfer to the zero address');
    if(typeof amountWei!=='bigint'||amountWei<=0n)throw Error('Invalid funding amount');
    const balance=await client.getBalance({address:to});
    if(balance>=amountWei){results.push({address:to,amountWei,status:'already_funded',balanceWei:balance});continue;}
    const nonce=await client.getTransactionCount({address:from.address,blockTag:'pending'});
    // Native funding: a plain value transfer to the EOA, no calldata.
    // Glamsterdam (EIP-2780): transfers to a not-yet-existing account cost
    // ~204,600 gas, so a generous limit is required for fresh wallets.
    const raw=await from.signTransaction({type:'eip1559',chainId:11155111,to,
      data:'0x',value:amountWei,nonce,gas:300000n,...fee});
    const hash=v.keccak256(raw);
    const returned=await client.sendRawTransaction({serializedTransaction:raw});
    if(!same(returned,hash))throw Error('Funding send was not acknowledged');
    const receipt=await client.waitForTransactionReceipt({hash,confirmations:Number(confirmations)});
    if(receipt.status!=='success')throw Error('Funding transfer failed: '+hash);
    const after=await client.getBalance({address:to});
    if(after<balance+amountWei)throw Error('Funding balance did not rise: '+to);
    results.push({address:to,amountWei,status:'funded',hash,blockNumber:Number(receipt.blockNumber),balanceWei:after});
  }
  return results;
}

function loadReceipts(out){
  try{return JSON.parse(readFileSync(out,'utf8'));}
  catch{return [];}
}

// Staged bundles travel through JSON, so every numeric field arrives as a
// string. Sign only after coercing back to exact bigints; a string value like
// "0" otherwise serializes as the non-canonical RLP byte 0x00 and nodes
// reject the transaction as undecodable.
function coerceStep(step){
  // Creation envelopes carry the zero-address sentinel; a real call never
  // targets it, so it signs as a contract creation (to omitted).
  const creation=typeof step.to==='string'&&step.to.toLowerCase()===v.zeroAddress.toLowerCase();
  const out={...step,chainId:Number(step.chainId),nonce:Number(step.nonce),
    to:creation?undefined:step.to,
    value:BigInt(step.value),gas:BigInt(step.gas),
    maxFeePerGas:BigInt(step.maxFeePerGas),maxPriorityFeePerGas:BigInt(step.maxPriorityFeePerGas),
    maxCost:BigInt(step.maxCost)};
  if(out.maxCost!==out.gas*out.maxFeePerGas)throw Error('Staged envelope max cost mismatch for '+step.stage);
  return out;
}

async function sendStagedBundle({client,steps,keysEnv,keysFor,out}){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const accounts=new Map(Object.entries(keysEnv).map(([name,key])=>{
    if(typeof key!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(key))throw Error('Invalid signer key material');
    const account=privateKeyToAccount(key);
    return [account.address.toLowerCase(),{name,account}];
  }));
  const journal=loadReceipts(out);
  const byDigest=new Map(journal.map(x=>[x.digest,x]));
  const results=[];
  for(const rawStep of steps){
    if(registrationDigest(rawStep)!==rawStep.digest)throw Error('Staged envelope digest mismatch for '+rawStep.stage);
    const step=coerceStep(rawStep);
    const from=v.getAddress(step.from);
    if(accounts.get(from.toLowerCase())===undefined&&keysFor)accounts.set(from.toLowerCase(),
      {name:keysFor(from),account:privateKeyToAccount(keysEnv[keysFor(from)])});
    const signer=accounts.get(from.toLowerCase());
    if(!signer)throw Error('No configured key for staged signer '+from);
    const prior=byDigest.get(step.digest.toLowerCase());
    if(prior&&['mined','ambiguous'].includes(prior.status)){results.push(prior);continue;}
    const raw=await signer.account.signTransaction({type:'eip1559',chainId:11155111,to:step.to,
      data:step.data,value:step.value,nonce:step.nonce,gas:step.gas,
      maxFeePerGas:step.maxFeePerGas,maxPriorityFeePerGas:step.maxPriorityFeePerGas});
    const hash=v.keccak256(raw);
    const record={stage:step.stage,digest:step.digest,hash,from,to:step.to,nonce:step.nonce};
    let receipt;
    try{
      const returned=await client.sendRawTransaction({serializedTransaction:raw});
      if(!same(returned,hash))throw Error('Send was not acknowledged');
      receipt=await client.waitForTransactionReceipt({hash,confirmations:2});
    }catch(error){
      // A provider that answers with a rejection (for example a decode error)
      // did not broadcast anything; only transport failures are ambiguous.
      const message=String(error.message);
      const definite=/failed to decode|invalid parameters|does not exist|malformed/i.test(message);
      record.status=definite?'rejected':'ambiguous';
      journal.push(record);
      writeFileSync(out,JSON.stringify(journal,null,1),{mode:0o600});
      throw Error((definite?'Rejected send for ':'Ambiguous send for ')+step.stage+' (hash '+hash+'): '+message);
    }
    record.status=receipt.status==='success'?'mined':'reverted';
    record.blockNumber=Number(receipt.blockNumber);
    journal.push(record);
    writeFileSync(out,JSON.stringify(journal,null,1),{mode:0o600});
    results.push(record);
  }
  return results;
}

module.exports={fundWallets,sendStagedBundle};
