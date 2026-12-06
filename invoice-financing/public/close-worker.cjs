const v=require('viem');
const {readCloseResult}=require('./execution.cjs');

async function verifyCloseEnvelope(step,raw){
  if(step.stage!=='close'||step.chainId!==11155111){
    throw Error('Expected a Sepolia close');
  }
  const tx=v.parseTransaction(raw);
  const from=await v.recoverTransactionAddress({serializedTransaction:raw});
  if(tx.type!=='eip1559'||tx.chainId!==11155111||!v.isAddressEqual(from,step.from)||
    !tx.to||!v.isAddressEqual(tx.to,step.to)||tx.nonce!==step.nonce||tx.data!==step.data||
    (tx.value??0n)!==0n||step.value!==0n||tx.gas!==step.gas||tx.maxFeePerGas!==step.maxFeePerGas||
    tx.maxPriorityFeePerGas!==step.maxPriorityFeePerGas||tx.accessList?.length||
    tx.gas*tx.maxFeePerGas!==step.maxCost){
    throw Error('Signed transaction differs from reviewed close');
  }
  return {hash:v.keccak256(raw),from,nonce:tx.nonce};
}

// Internal only. The reviewed step comes from the configured signer pipeline.
async function sendPreparedClose({client,journal,step,attempt,raw}){
  if(await client.getChainId()!==11155111)throw Error('Expected a Sepolia close');
  const {hash,from,nonce}=await verifyCloseEnvelope(step,raw);
  const pending=journal.begin({...attempt,hash,broadcaster:from,nonce});
  if(!pending.started)return {hash:pending.attempt.hash,state:pending.attempt.state};
  try{
    const returned=await client.sendRawTransaction({serializedTransaction:raw});
    if(returned!==hash)return {hash,state:'unverified'};
  }catch{return {hash,state:'unverified'};}
  const observed=journal.record(attempt.dealId,{hash,state:'submitted'});
  return {hash,state:observed.state};
}

async function reconcileClose({client,journal,deal}){
  const attempt=journal.get(deal.id);
  if(!attempt)return null;
  if(attempt.quoteDigest!==deal.quoteDigest.toLowerCase())throw Error('Close quote changed');
  if(['confirmed','denied'].includes(attempt.state))return attempt;
  const {governed,settlement,lenderAgent:requester}=deal.config;
  const observed=await readCloseResult(client,{hash:attempt.hash,governed,settlement,requester,
    broadcaster:attempt.broadcaster,recipient:deal.terms.recipient,quote:deal.quoteDigest,
    tag:deal.proof.signals[0],advance:deal.terms.advance,quoteNonce:deal.terms.nonce});
  if(!['confirmed','denied'].includes(observed.state))return {...attempt,state:observed.state};
  return journal.record(deal.id,observed);
}

module.exports={verifyCloseEnvelope,sendPreparedClose,reconcileClose};
