const {isDeepStrictEqual}=require('node:util');
const {isHash}=require('viem');
const {createPairingLookup}=require('./pairing.cjs');
const {createDealIntake}=require('./deal-intake.cjs');
const {verifiedFundingFor}=require('./funding-readiness.cjs');
const {createClosePipeline}=require('./close-pipeline.cjs');
const {readLenderPolicy}=require('./governed-policy.cjs');

// All signer and pairing providers are trusted operator configuration. The
// returned functions do not accept a transaction target from an agent.
function createVerifiedParticipantFunding({client,budget,lookupPairing,readPolicy=readLenderPolicy}){
  return verifiedFundingFor({client,budget,lookupPairing:async(id,block,deal)=>{
    if(!isHash(deal.pairingId??''))return null;
    const pair=await lookupPairing(deal.pairingId,block);
    if(!pair||!isDeepStrictEqual(pair.config,deal.config)||await readPolicy(client,pair.config,block)!==true)return null;
    return {...pair,reservationId:id};
  }});
}

function createParticipantBackend({client,registrar,artifact,getRecord,lookupPairing,
  authenticate,issuer,deals,budget,journal,limits,signLender,signBroadcaster,authorizeBroadcast,
  buildClose=createClosePipeline,readPolicy}){
  const lookup=lookupPairing??createPairingLookup({client,registrar,artifact,getRecord});
  const verifiedFunding=createVerifiedParticipantFunding({client,budget,lookupPairing:lookup,readPolicy});
  const intake=createDealIntake({client,authenticate,issuer,store:deals,lookupPairing:lookup});
  const submitClose=buildClose({client,journal,limits,verifiedFunding,signLender,signBroadcaster,authorizeBroadcast});
  return {intake,submitClose};
}

module.exports={createParticipantBackend,createVerifiedParticipantFunding};
