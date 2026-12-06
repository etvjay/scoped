import {postJson} from './onboarding.mjs';

const roleKeys=['lenderOwner','lenderAgent','broadcaster','recovery'];
const validAddress=value=>typeof value==='string'&&/^0x[0-9a-fA-F]{40}$/.test(value)&&!/^0x0{40}$/.test(value);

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
      if(typeof hash!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(hash))throw Error('Enter the original settlement transaction hash.');
      return post('/participant/settlement',{...pairingInput(authorization,mode,roles),hash});
    }
  };
}
