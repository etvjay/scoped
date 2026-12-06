/* global snarkjs */
const FIELD=21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const UINT64=1n<<64n;
const ASSET=0x1c7d4b196cb0c7b01d743fbc6116a902379c7238n;
const uint=(value,limit=FIELD)=>{
  if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,77})$/.test(value)||BigInt(value)>=limit)throw Error();
  return BigInt(value);
};
const asset=value=>{
  if(typeof value!=='string'||!/^0x[0-9a-f]{40}$/i.test(value)||BigInt(value)!==ASSET)throw Error();
  return ASSET;
};
self.onmessage=async({data:{id,credential,deal}})=>{
  try{
    const business=uint(credential.business),issuerX=uint(credential.issuerX),issuerY=uint(credential.issuerY);
    const face=uint(credential.face,UINT64),advance=uint(deal.advance,UINT64);
    if(business!==uint(deal.business)||issuerX!==uint(deal.issuerX)||issuerY!==uint(deal.issuerY)||
      asset(credential.asset)!==asset(deal.asset)||advance===0n||advance*5n>face*4n||
      typeof deal.quoteDigest!=='string'||!/^0x[0-9a-f]{64}$/i.test(deal.quoteDigest))throw Error();
    const digest=BigInt(deal.quoteDigest);
    const quoteHi=digest>>128n,quoteLo=BigInt.asUintN(128,digest);
    const witness={business,issuerX,issuerY,face,advance,asset:ASSET,quoteHi,quoteLo,
      invoiceId:uint(credential.invoiceId),rX:uint(credential.rX),rY:uint(credential.rY),s:uint(credential.s)};
    if(!self.snarkjs)importScripts('proof/snarkjs.min.js');
    const {proof,publicSignals}=await snarkjs.groth16.fullProve(witness,'proof/invoice.wasm',
      'proof/invoice.zkey',undefined,undefined,{singleThread:true});
    const response=await fetch('proof/verification.json');
    if(!response.ok||!(await snarkjs.groth16.verify(await response.json(),publicSignals,proof)))throw Error();
    self.postMessage({id,proof:{a:proof.pi_a.slice(0,2),
      b:proof.pi_b.slice(0,2).map(([x,y])=>[y,x]),c:proof.pi_c.slice(0,2),signals:publicSignals}});
  }catch{self.postMessage({id,error:'Could not generate a proof for this reviewed quote.'});}
};
