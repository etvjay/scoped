const v=require('viem');
const {normalize}=require('viem/ens');
const {resolveAgent}=require('./agent.cjs');
const {agentContext}=require('./deal.cjs');
const {acceptanceData}=require('./signing.cjs');
const {verifySignature}=require('./signing.cjs');
const {schemas,validateToolInput}=require('./agent-tool-schema.cjs');

function resultOnly(result){
  if(!result)return {state:'not_submitted'};
  const {state,hash,internalId,bloxStatus,blockNumber,payout}=result;
  if(!v.isHash(hash)||!['approval_required','submitted','unverified','denied','confirmed'].includes(state))throw Error('Invalid execution result');
  return {state,hash,...(typeof internalId==='bigint'&&{internalId}),...([5,6].includes(bloxStatus)&&{bloxStatus}),
    ...(typeof blockNumber==='bigint'&&{blockNumber}),...(state==='confirmed'&&typeof payout==='bigint'&&{payout})};
}

// Callbacks operate on trusted stored deals, not arbitrary submitted targets.
function agentApi({loadDeal,getHead,readersFor,submitClose,readResult,assertPreviewOpen}){
  return async (method,input)=>{
    if(!validateToolInput(method,input))throw Error('Invalid agent tool input');
    const deal=await loadDeal(input.dealId);
    if(!deal||deal.id!==input.dealId||deal.chainId!==11155111)throw Error('Deal not found');
    if(method==='get_execution_result')return resultOnly(await readResult(deal));
    if(method==='get_quote_and_proof')return agentContext(deal);
    if(method==='resolve_deal'&&normalize(input.exporterName)!==normalize(deal.exporterName)){
      throw Error('Deal namespace mismatch');
    }
    const head=await getHead();
    const identity=await resolveAgent({chainId:deal.chainId,exporterName:deal.exporterName,blockNumber:head.number},readersFor(deal));
    if(method==='resolve_deal')return {dealId:deal.id,exporterName:deal.exporterName,...identity};
    const context=agentContext(deal);
    if(context.terms.deadline<=head.timestamp)throw Error('Quote expired');
    const acceptance=acceptanceData({...context,invoiceTag:context.proof.signals[0]});
    if(method==='preview_close'){
      if(assertPreviewOpen)await assertPreviewOpen(deal,head.number);
      return {dealId:deal.id,quoteDigest:context.quoteDigest,blockNumber:head.number,
        signer:identity.signer,acceptance,terms:context.terms};
    }
    if(input.quoteDigest.toLowerCase()!==context.quoteDigest.toLowerCase())throw Error('Reviewed quote does not match');
    try{await verifySignature(acceptance,input.signature,identity.signer);}
    catch{throw Error('authority_changed');}
    return resultOnly(await submitClose({deal,acceptance:input.signature,blockNumber:head.number}));
  };
}

module.exports={agentApi,schemas};
