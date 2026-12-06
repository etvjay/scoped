const {setTimeout:delay}=require('node:timers/promises');

// The caller supplies a transaction whose inputs, change, and fee were approved.
async function submitTachi({sdk,client,tx,signer,emit,attempts=12,interval=2500}) {
  const signed=await sdk.signEVMTx(tx,signer);
  const transactionId=await sdk.evmTxHash(signed);
  const event={step:'tachi',chainId:sdk.EVM_CHAIN_ID,transactionId,
    explorer:'https://signet.tachibtcscan.com/tx/'+transactionId};
  emit({...event,state:'submitting'});
  let result;
  try { ({result}=await client.sendEvmTx(signed)); }
  catch { throw new Error('Tachi submission unverified; look up the hash before retrying'); }
  if (result?.code!==0) throw new Error('Tachi did not confirm acceptance');
  emit({...event,state:'submitted'});
  for (let i=0;i<attempts;i++) {
    let receipt;
    try { receipt=await client.getEvmReceipt(transactionId); } catch {}
    if (receipt?.status===0||receipt?.status===1) {
      emit({...event,state:receipt.status===1?'success':'reverted',
        block:receipt.block_height??receipt.height,contractAddress:receipt.contract_address??null});
      if (receipt.status!==1) throw new Error('Tachi transaction reverted');
      return receipt;
    }
    if (i+1<attempts) await delay(interval);
  }
  emit({...event,state:'unverified'});
  throw new Error('Tachi receipt unverified; do not resubmit');
}
async function runTachi(config,approval,emit) {
  const {createHash}=require('node:crypto');
  const sdk=require('@tachibtc/tachi-sdk-ts');
  const {pubKey,input,inputSats,gasLimit,nonce,to,data}=config;
  const hex=(s,n)=>typeof s==='string'&&new RegExp('^[a-f0-9]{'+n+'}$','i').test(s);
  const uint=s=>typeof s==='string'&&/^\d{1,16}$/.test(s);
  if (!hex(pubKey,64)||!hex(input,64)||![inputSats,gasLimit,nonce].every(uint)||
      (to!==undefined&&!hex(to,40))||typeof data!=='string'||!/^(?:[a-f0-9]{2})+$/i.test(data))
    throw new Error('Invalid Tachi transaction plan');
  const common={pubKey,inputs:[input],nonce:BigInt(nonce),gasLimit:BigInt(gasLimit),gasPrice:1n};
  const fee=sdk.maxGasFeeSats(common);
  const change=BigInt(inputSats)-fee;
  if (change<0n) throw new Error('Tachi input cannot cover maximum gas');
  const args={...common,outputs:change?[{owner:pubKey,amount:change}]:[]};
  const tx=to?sdk.buildCallTx({...args,to,data}):sdk.buildDeployTx({...args,initCode:data});
  const plan={network:'tachi-signet',pubKey,input,inputSats,gasLimit,nonce,to:to??null,data,
    feeSats:fee.toString(),changeSats:change.toString()};
  const digest=createHash('sha256').update(JSON.stringify(plan)).digest('hex');
  if (!approval) { emit({step:'tachi',state:'approval-required',plan,digest}); return; }
  if (approval!=='--approve='+digest) throw new Error('Tachi approval digest mismatch');
  const {schnorr}=require('@noble/curves/secp256k1.js');
  const key=process.env.TACHI_PRIVATE_KEY?.replace(/^0x/,'');
  if (!hex(key,64)) throw new Error('Set TACHI_PRIVATE_KEY');
  const secret=Buffer.from(key,'hex');
  if (Buffer.from(schnorr.getPublicKey(secret)).toString('hex')!==pubKey.toLowerCase())
    throw new Error('Tachi signer does not match the plan');
  const client=new sdk.TachiClient({baseUrl:'https://rpc-signet.tachibtc.com',timeoutMs:5000});
  if (await client.getEvmNonce(pubKey)!==common.nonce) throw new Error('Tachi nonce changed');
  const {vtxos}=await client.getAddressVtxos(pubKey);
  const vtxo=vtxos.find(v=>v.id.toLowerCase()===input.toLowerCase());
  if (!vtxo||String(vtxo.amount)!==inputSats||vtxo.owner?.toLowerCase()!==pubKey.toLowerCase()||
      vtxo.spent!==false||vtxo.locked===true)
    throw new Error('Approved Tachi input not verified');
  await submitTachi({sdk,client,tx,signer:hash=>schnorr.sign(hash,secret),emit});
}
module.exports={submitTachi,runTachi};
