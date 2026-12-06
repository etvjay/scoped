const {isDeepStrictEqual}=require('node:util');
const {hashTypedData,isHash,zeroAddress}=require('viem');
const {agentContext}=require('./deal.cjs');
const {ensName}=require('./agent.cjs');
const {quoteData}=require('./signing.cjs');
const {stringify}=require('./agent-mcp.cjs');
const {validateToolInput}=require('./agent-tool-schema.cjs');

const namespace=/^[a-z0-9-]+\.invoice-financing-sandbox\.eth$/;
const decimal=x=>{
  if(typeof x!=='string'||!/^(0|[1-9][0-9]{0,77})$/.test(x))throw Error('Invalid decimal');
  return BigInt(x);
};

function projectPublicDeal(deal){
  return JSON.parse(stringify({...agentContext(deal),exporterName:ensName(deal.exporterName)}));
}

function loadPublicCatalog(entries){
  if(!Array.isArray(entries)||entries.length>64)throw Error('Invalid public catalog');
  const deals=new Map();
  for(const entry of entries){
    try{
      const {chainId,dealId,exporterName,settlement,quoteDigest,lenderSignature,terms,proof}=entry;
      if(chainId!==11155111||!validateToolInput('resolve_deal',{dealId,exporterName})||
        !namespace.test(exporterName)||!isHash(quoteDigest)||deals.has(dealId))throw Error();
      const deal={id:dealId,exporterName,chainId,config:{settlement},quoteDigest,lenderSignature,
        terms:{recipient:terms.recipient,...Object.fromEntries(['amountIn','advance','deadline','nonce'].map(k=>[k,decimal(terms[k])]))},
        proof:{a:proof.a.map(decimal),b:proof.b.map(row=>row.map(decimal)),c:proof.c.map(decimal),signals:proof.signals.map(decimal)}};
      // Require the canonical projection, not a loose object that might also contain private fields.
      const digest=BigInt(quoteDigest), {signals}=deal.proof;
      if(!isDeepStrictEqual(entry,projectPublicDeal(deal))||settlement===zeroAddress||
        hashTypedData(quoteData({chainId,settlement,terms:deal.terms},0n))!==quoteDigest||
        signals[6]!==deal.terms.advance||signals[7]!==digest>>128n||signals[8]!==BigInt.asUintN(128,digest))throw Error();
      deals.set(dealId,deal);
    }catch{throw Error('Invalid public catalog');}
  }
  return id=>deals.get(id);
}

module.exports={projectPublicDeal,loadPublicCatalog};
