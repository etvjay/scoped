const {getAddress,isHash}=require('viem');
const uint=(value,bits=256)=>{
  if(typeof value!=='bigint'||value<0n||value>=1n<<BigInt(bits))throw Error('Invalid unsigned integer');
  return value;
};
const tuple=(x,len,convert)=>{
  if(!Array.isArray(x)||x.length!==len)throw Error('Invalid proof shape');
  return Array.from(x,convert);
};
const coordinate=x=>uint(x);

function termsOnly({amountIn,advance,recipient,deadline,nonce}){
  return {amountIn:uint(amountIn),advance:uint(advance,64),recipient:getAddress(recipient),
    deadline:uint(deadline,64),nonce:uint(nonce)};
}
function proofOnly({a,b,c,signals}){
  return {a:tuple(a,2,coordinate),b:tuple(b,2,row=>tuple(row,2,coordinate)),
    c:tuple(c,2,coordinate),signals:tuple(signals,9,coordinate)};
}
async function validateProof({deal,proof,now,blockNumber},verify){
  if(deal.chainId!==11155111||!isHash(deal.quoteDigest)||typeof blockNumber!=='bigint'||blockNumber<0n)throw Error('Invalid Sepolia deal');
  const terms=termsOnly(deal.terms);
  if(terms.deadline<=uint(now)||terms.advance===0n||terms.amountIn===0n)throw Error('Quote expired or empty');
  const clean=proofOnly(proof), digest=BigInt(deal.quoteDigest), cfg=deal.config;
  const expected=[cfg.issuerX,cfg.issuerY,cfg.business,BigInt(getAddress(cfg.asset)),terms.advance,digest>>128n,BigInt.asUintN(128,digest)];
  if(expected.some((value,i)=>clean.signals[i+2]!==value))throw Error('Proof binding mismatch');
  if(await verify(clean,blockNumber,getAddress(cfg.verifier))!==true)throw Error('Proof verifier rejected');
  return clean;
}
function agentContext(deal){
  const {v,r,s}=deal.lenderSignature;
  if(![27,28].includes(v)||!isHash(r)||!isHash(s))throw Error('Invalid lender signature shape');
  return {dealId:deal.id,chainId:deal.chainId,settlement:getAddress(deal.config.settlement),
    quoteDigest:deal.quoteDigest,terms:termsOnly(deal.terms),lenderSignature:{v,r,s},proof:proofOnly(deal.proof)};
}
module.exports={validateProof,agentContext,termsOnly,proofOnly};
