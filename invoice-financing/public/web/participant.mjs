import {postJson} from './onboarding.mjs';

const roleKeys=['lenderOwner','lenderAgent','broadcaster','recovery'];
const validAddress=value=>typeof value==='string'&&/^0x[0-9a-fA-F]{40}$/.test(value)&&!/^0x0{40}$/.test(value);
const validHash=value=>typeof value==='string'&&/^0x[0-9a-fA-F]{64}$/.test(value);
const decimals=1000000n, faceLimit=1n<<64n;
const asset='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const maxInput=100000000000000n, uintLimit=1n<<256n;
const uint=(value,limit=uintLimit)=>typeof value==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(value)&&BigInt(value)<limit;
const fields=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const tuple=(value,length,check)=>Array.isArray(value)&&value.length===length&&
  Array.from(value).every(item=>check(item));

function dealInput(authorization,pairingId){
  if(!validHash(pairingId))throw Error('Verify the settlement pairing first.');
  return {authorization,pairingId};
}

function checkTerms(terms,exporter){
  if(!fields(terms,['recipient','advance','amountIn','deadline','nonce'])||!validAddress(terms.recipient)||
    terms.recipient.toLowerCase()!==exporter?.toLowerCase()||!uint(terms.advance,faceLimit)||terms.advance==='0'||
    !uint(terms.amountIn,maxInput+1n)||terms.amountIn==='0'||!uint(terms.deadline,faceLimit)||terms.deadline==='0'||
    !uint(terms.nonce)){
    throw Error('Invalid quote terms. Use up to 0.0001 WETH and a positive test USDC advance.');
  }
  return terms;
}

function faceUnits(value){
  if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,13})(\.[0-9]{1,6})?$/.test(value)){
    throw Error('Enter a face value in test USDC with at most six decimals.');
  }
  const [whole,fraction='']=value.split('.');
  const units=BigInt(whole)*decimals+BigInt(fraction.padEnd(6,'0'));
  if(units===0n||units>=faceLimit)throw Error('Face value is out of range.');
  return String(units);
}

export function invoiceReview({invoiceId,business,face,asset:token}){
  if(![invoiceId,business,face].every(value=>typeof value==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(value))||
    typeof token!=='string'||token.toLowerCase()!==asset.toLowerCase()||BigInt(face)===0n||BigInt(face)>=faceLimit){
    throw Error('Invalid synthetic invoice.');
  }
  const units=BigInt(face);
  const fraction=String(units%decimals).padStart(6,'0').replace(/0+$/,'');
  return `Synthetic invoice review (Sepolia only)\n\nInvoice ID: ${invoiceId}\nExporter binding: ${business}\n`+
    `Face value: ${units/decimals}${fraction?'.'+fraction:''} test USDC\nPayout asset: ${asset}\n\n`+
    'Private exporter copy. No real payment is due. This does not authenticate a document or establish a legal assignment.';
}

function pairingInput(authorization,mode,roles){
  if(mode==='sandbox')return {authorization,mode};
  if(mode!=='byo')throw Error('Choose a funding mode.');
  if(!roleKeys.every(key=>validAddress(roles?.[key])))throw Error('Enter a valid address for each BYO role.');
  return {authorization,mode,...Object.fromEntries(roleKeys.map(key=>[key,roles[key]]))};
}

export function createParticipantFlow({post=postJson}={}){
  return {
    async pair(authorization,mode,roles){
      return post('/participant/pair',pairingInput(authorization,mode,roles));
    },
    async settlement(authorization,mode,roles,hash){
      if(!validHash(hash))throw Error('Enter the original settlement transaction hash.');
      return post('/participant/settlement',{...pairingInput(authorization,mode,roles),hash});
    },
    async mint(authorization,mode,roles,hash){
      if(!validHash(hash))throw Error('Enter the original governed mint transaction hash.');
      return post('/participant/mint',{...pairingInput(authorization,mode,roles),hash});
    },
    async issue(authorization,pairingId,face){
      return post('/participant/issue',{...dealInput(authorization,pairingId),face:faceUnits(face)});
    },
    async quote(authorization,pairingId,{advance,amountIn,deadline,nonce}){
      const recipient=authorization?.request?.exporter;
      const terms=checkTerms({recipient,advance:faceUnits(advance),amountIn,deadline,nonce},recipient);
      return post('/participant/quote',{...dealInput(authorization,pairingId),terms});
    },
    async attach(authorization,pairingId,quote,dealId,lenderSignature,proof){
      if(!fields(proof,['a','b','c','signals'])||!tuple(proof.a,2,uint)||!tuple(proof.b,2,row=>tuple(row,2,uint))||
        !tuple(proof.c,2,uint)||!tuple(proof.signals,9,uint))throw Error('Select only the public proof.json from the local prover.');
      if(!validHash(quote?.quoteDigest)||typeof dealId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(dealId)||
        !fields(lenderSignature,['v','r','s'])||![27,28].includes(lenderSignature.v)||
        !validHash(lenderSignature.r)||!validHash(lenderSignature.s))throw Error('Expected the reviewed quote and lender signature.');
      const terms=checkTerms(quote.typed?.message,authorization?.request?.exporter);
      return post('/participant/attach',{...dealInput(authorization,pairingId),terms,dealId,lenderSignature,proof});
    },
    async appointment(authorization,agentName){
      if(typeof agentName!=='string'||!agentName||agentName.length>253)throw Error('Enter the agent ENS name.');
      return post('/participant/appointment',{authorization,agentName});
    },
    async close(authorization,dealId,action){
      if(typeof dealId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(dealId))throw Error('Enter a valid deal ID.');
      if(action==='funding')return post('/participant/funding',{authorization,dealId});
      if(action!=='preview'&&action!=='result')throw Error('Unknown close read.');
      return post('/participant/close-'+action,{authorization,dealId});
    }
  };
}
