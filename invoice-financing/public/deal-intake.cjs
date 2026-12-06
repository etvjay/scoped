const v=require('viem');
const {verifyOnSepolia}=require('./chain.cjs');
const {proofOnly}=require('./deal.cjs');
const {MAX_INPUT}=require('./funding.cjs');
const {previewMarketQuote}=require('./settlement-plan.cjs');
const {quoteData}=require('./signing.cjs');

// Authentication and the pairing lookup are trusted server adapters. The
// participant never supplies contract addresses or private data to proof intake.
function createDealIntake({client,authenticate,lookupPairing,issuer,store,market=previewMarketQuote,
  verify=(proof,block,verifier)=>verifyOnSepolia(client,proof,block,verifier)}){
  async function context({pairingId,authorization}){
    const exporter=await authenticate(authorization);
    if(!v.isAddress(exporter??'')||exporter===v.zeroAddress)throw Error('Expected authenticated exporter');
    if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
    const head=await client.getBlock();
    if(typeof head.number!=='bigint'||typeof head.timestamp!=='bigint')throw Error('Expected pinned quote block');
    const pair=await lookupPairing(pairingId,head.number);
    if(!pair||!v.isAddressEqual(pair.exporter,exporter)||!['sandbox','byo'].includes(pair.mode)){
      throw Error('No verified pairing for exporter');
    }
    return {pair,head};
  }
  function prepare(pair,head,terms){
    const typed=quoteData({chainId:11155111,settlement:pair.config.settlement,terms},head.timestamp);
    const {recipient,amountIn,advance}=typed.message;
    if(!v.isAddressEqual(pair.exporter,recipient))throw Error('Quote recipient must match the exporter');
    if(amountIn>MAX_INPUT)throw Error('Quote exceeds the fixed input cap');
    if(pair.mode==='sandbox'&&advance>1000000n)throw Error('Quote exceeds the sandbox advance cap');
    return {typed,quoteDigest:v.hashTypedData(typed)};
  }
  return {
    async issue(input){
      const {pair}=await context(input);
      const {business,asset,issuerX,issuerY}=pair.config;
      if(issuerX!==issuer.publicKey.issuerX||issuerY!==issuer.publicKey.issuerY)throw Error('Pairing issuer mismatch');
      return issuer.issue({business,asset,face:input.face});
    },
    async quote(input){
      const {pair,head}=await context(input);
      const {typed,quoteDigest}=prepare(pair,head,input.terms);
      const {amountIn,advance}=typed.message;
      return {typed,quoteDigest,market:await market(client,{blockNumber:head.number,amountIn,advance})};
    },
    async attach(input){
      const {pair,head}=await context(input);
      const {typed,quoteDigest}=prepare(pair,head,input.terms);
      const {v:recovery,r,s}=input.lenderSignature;
      return store.put({now:head.timestamp,blockNumber:head.number,deal:{
        id:input.dealId,chainId:11155111,pairingId:pair.pairingId,exporterName:pair.exporterName,config:pair.config,
        terms:typed.message,quoteDigest,lenderSignature:{v:recovery,r,s},proof:proofOnly(input.proof)
      }},verify);
    }
  };
}

module.exports={createDealIntake};
