const v=require('viem');
const {gate}=require('./execution.cjs');
const {prepareCloseAuthorization,completeCloseAuthorization}=require('./close-authorization.cjs');
const {reviewWalletStep}=require('./wallet-provision.cjs');
const {sendPreparedClose,verifyCloseEnvelope}=require('./close-worker.cjs');
const payoutAbi=v.parseAbi(['event Transfer(address indexed from,address indexed to,uint256 value)']);
const USDC='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const closeSelector=v.toFunctionSelector(gate.find(item=>item.name==='close'));
const same=(a,b)=>a&&b&&v.isAddressEqual(a,b);

async function simulateSignedClose(client,{deal,step,blockNumber}){
  const {governed,settlement,lenderAgent}=deal.config;
  if(deal.chainId!==11155111||!same(step.to,governed)||step.value!==0n||
    typeof blockNumber!=='bigint'||blockNumber<0n)throw Error('Invalid close simulation');
  const hex=n=>v.toHex(BigInt(n));
  const call={from:step.from,to:step.to,input:step.data,value:hex(step.value),gas:hex(step.gas),
    nonce:hex(step.nonce),maxFeePerGas:hex(step.maxFeePerGas),maxPriorityFeePerGas:hex(step.maxPriorityFeePerGas)};
  const result=await client.request({method:'eth_simulateV1',
    params:[{validation:true,blockStateCalls:[{calls:[call]}]},hex(blockNumber)]});
  const observed=result?.[0]?.calls?.[0];
  if(observed?.status!=='0x1'||!Array.isArray(observed.logs))throw Error('Outer close simulation did not succeed');
  const {readInnerOutcomes}=await import('@bloxchain/sdk');
  const inner=readInnerOutcomes(observed.logs,{address:governed});
  if(inner.length!==1||inner[0].status!==5||inner[0].functionHash!==closeSelector||
    !same(inner[0].target,settlement)||!same(inner[0].requester,lenderAgent)){
    throw Error('Simulated internal close did not succeed');
  }
  const {recipient,advance}=deal.terms,tag=deal.proof.signals[0];
  const events=v.parseEventLogs({abi:gate,eventName:'Financed',logs:observed.logs.filter(x=>same(x.address,settlement))});
  const payouts=v.parseEventLogs({abi:payoutAbi,eventName:'Transfer',logs:observed.logs.filter(x=>same(x.address,USDC))})
    .filter(x=>same(x.args.from,settlement)&&same(x.args.to,recipient));
  if(events.length!==1||events[0].args.quote!==deal.quoteDigest||events[0].args.tag!==tag||
    !same(events[0].args.recipient,recipient)||events[0].args.advance!==advance||
    payouts.length!==1||payouts[0].args.value!==advance)throw Error('Simulation did not show the exact payout');
  return {payout:advance,internalId:inner[0].txId};
}

// Opt-in composition for an operator with verified funding and separate signing
// providers. No provider, signing key or live broadcast is enabled by default.
function createClosePipeline({client,journal,limits,verifiedFunding,signLender,signBroadcaster,authorizeBroadcast,
  prepare=prepareCloseAuthorization,complete=completeCloseAuthorization,simulate=simulateSignedClose,
  review=(rpc,step,signer)=>reviewWalletStep(rpc,{step,signer,limits})}){
  if([verifiedFunding,signLender,signBroadcaster,authorizeBroadcast].some(f=>typeof f!=='function')){
    throw Error('Close pipeline requires funding, signing and broadcast authorization providers');
  }
  return async ({deal,acceptance,blockNumber})=>{
    if(await verifiedFunding({deal,blockNumber})!==true)throw Error('Verified close funding is required');
    const prepared=await prepare(client,{deal,acceptance,blockNumber,
      innerGas:limits.innerGas,maxGasPrice:limits.maxFeePerGas});
    const prior=journal.get(deal.id);
    if(prior&&(prior.state!=='denied'||v.isAddressEqual(prior.delegate,prepared.delegate))){
      return {hash:prior.hash,state:prior.state};
    }
    const attempt={dealId:deal.id,quoteDigest:deal.quoteDigest,delegate:prepared.delegate};
    let draft=journal.getDraft(deal.id,prepared.delegate),raw,simulated=false;
    if(!draft){
      const signature=await signLender({address:deal.config.lenderAgent,typedData:prepared.typedData});
      const call=await complete(prepared,signature);
      const step=await review(client,call,deal.config.broadcaster);
      await simulate(client,{deal,step,blockNumber});
      raw=await signBroadcaster(step);
      const {hash}=await verifyCloseEnvelope(step,raw);
      draft=journal.saveDraft({...attempt,hash,step});
      simulated=draft.hash===hash;
    }
    const {step,hash}=draft;
    if(draft.quoteDigest!==deal.quoteDigest||!same(step.from,deal.config.broadcaster)||!same(step.to,deal.config.governed)){
      throw Error('Stored close review changed');
    }
    if(await authorizeBroadcast({chainId:11155111,hash,step,dealId:deal.id})!==true)return {state:'approval_required',hash};
    const counts=await Promise.all(['latest','pending'].map(blockTag=>client.getTransactionCount({address:step.from,blockTag})));
    if(counts.some(n=>n!==step.nonce))throw Error('Reviewed close nonce changed');
    if(!simulated)await simulate(client,{deal,step,blockNumber});
    if(!simulated)raw=await signBroadcaster(step);
    if((await verifyCloseEnvelope(step,raw)).hash!==hash)throw Error('Signed close does not match approved hash');
    return sendPreparedClose({client,journal,step,raw,attempt});
  };
}

module.exports={simulateSignedClose,createClosePipeline};
