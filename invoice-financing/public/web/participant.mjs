import {postJson} from './onboarding.mjs';

const roleKeys=['lenderOwner','lenderAgent','broadcaster','recovery'];
const validAddress=value=>typeof value==='string'&&/^0x[0-9a-fA-F]{40}$/.test(value)&&!/^0x0{40}$/.test(value);
const validHash=value=>typeof value==='string'&&/^0x[0-9a-fA-F]{64}$/.test(value);
const decimals=1000000n, faceLimit=1n<<64n;
const asset='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';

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
    async issue(authorization,pairingId,face){
      if(!validHash(pairingId))throw Error('Verify the settlement pairing first.');
      return post('/participant/issue',{authorization,pairingId,face:faceUnits(face)});
    }
  };
}
