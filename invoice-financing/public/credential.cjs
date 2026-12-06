const {randomBytes}=require('node:crypto');
const {isAbsolute}=require('node:path');
const {buildEddsa}=require('circomlibjs');
const {getAddress,isHash,toHex}=require('viem');
const {prove}=require('../proof.cjs');
const {proofOnly}=require('./deal.cjs');

const ASSET='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const FIELD=21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const UINT64=1n<<64n;
const within=(n,bound,min=0n)=>typeof n==='bigint'&&n>=min&&n<bound;
let eddsaPromise;
const getEddsa=()=>eddsaPromise??=buildEddsa();

function invoiceFields({business,asset,face}){
  if(!within(business,FIELD)||!within(face,UINT64,1n)||getAddress(asset)!==ASSET)throw Error('Invalid synthetic invoice field');
  return {business,asset:ASSET,face};
}

async function createDemoIssuer(secret){
  if(!(secret instanceof Uint8Array)||secret.length!==32)throw Error('Expected 32-byte demo issuer key');
  const key=Buffer.from(secret);
  const eddsa=await getEddsa(), F=eddsa.babyJub.F;
  const [issuerX,issuerY]=eddsa.prv2pub(key).map(x=>F.toObject(x));
  return {
    publicKey:Object.freeze({issuerX,issuerY}),
    issue(fields){
      const {business,asset,face}=invoiceFields(fields);
      const invoiceId=BigInt(toHex(randomBytes(31)));
      const {R8,S}=eddsa.signPoseidon(key,eddsa.poseidon([invoiceId,business,BigInt(asset),face]));
      return {invoiceId,business,asset,face,issuerX,issuerY,rX:F.toObject(R8[0]),rY:F.toObject(R8[1]),s:S};
    }
  };
}

// Credential stays on the exporter device. Only the Solidity proof shape leaves.
async function proveCredential({dir,credential,deal}){
  if(!isAbsolute(dir)||!isHash(deal.quoteDigest)||!within(deal.advance,UINT64,1n))throw Error('Invalid proof request');
  const {business,asset,face}=invoiceFields(credential);
  const {invoiceId,issuerX,issuerY,rX,rY,s}=credential;
  if(business!==deal.business||asset!==getAddress(deal.asset)||issuerX!==deal.issuerX||issuerY!==deal.issuerY){
    throw Error('Invoice credential binding mismatch');
  }
  if(deal.advance*5n>face*4n)throw Error('Advance exceeds 80% cap');
  const eddsa=await getEddsa(), F=eddsa.babyJub.F;
  if(![invoiceId,issuerX,issuerY,rX,rY].every(x=>within(x,FIELD))||!within(s,eddsa.babyJub.subOrder)||
    !eddsa.verifyPoseidon(eddsa.poseidon([invoiceId,business,BigInt(asset),face]),{R8:[F.e(rX),F.e(rY)],S:s},
      [F.e(issuerX),F.e(issuerY)])){
    throw Error('Invalid invoice credential signature');
  }
  const digest=BigInt(deal.quoteDigest);
  const {solidity:p}=await prove(dir,{invoiceId,face,business,asset:BigInt(asset),advance:deal.advance,
    quoteHi:digest>>128n,quoteLo:BigInt.asUintN(128,digest),issuerX,issuerY,rX,rY,s});
  return proofOnly({a:p.a.map(BigInt),b:p.b.map(row=>row.map(BigInt)),c:p.c.map(BigInt),signals:p.signals.map(BigInt)});
}

module.exports={createDemoIssuer,proveCredential};
