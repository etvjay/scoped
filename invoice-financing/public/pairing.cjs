const {ROOT,planExporterNamespace}=require('./namespace.cjs');
const {readGovernedPair}=require('./governed-provision.cjs');
const {readSettlementDeployment,planSettlement}=require('./settlement-plan.cjs');

// getRecord is a trusted backend lookup of an original reviewed deployment,
// never a participant-provided address or receipt.
function createPairingLookup({client,registrar,artifact,getRecord,
  readExporter=(input,blockNumber)=>planExporterNamespace(client,{...input,registrar,blockNumber}),
  readGoverned=readGovernedPair,readSettlement=readSettlementDeployment}){
  return async (id,blockNumber)=>{
    if(typeof blockNumber!=='bigint'||blockNumber<0n)throw Error('Expected pinned pairing block');
    const record=await getRecord(id);
    if(!record||!['byo','sandbox'].includes(record.mode)||!record.settlement)return null;
    const {mode,exporter,exporterLabel,lenderOwner,lenderAgent,broadcaster,recovery,issuerX,issuerY}=record;
    const registered=await readExporter({exporter,exporterLabel},blockNumber);
    if(registered.state!=='registered')return null;
    const roles={chainId:11155111,exporter,lenderOwner,lenderAgent,broadcaster,recovery};
    const account=await readGoverned(client,roles,blockNumber);
    if(account.state!=='minted'||account.pairingId!==id)return null;
    const {governed,pairingId}=account;
    const input={namespace:{rootLabel:ROOT.label,rootOwner:ROOT.owner,appRegistry:ROOT.registry,
      exporterLabel,exporterOwner:exporter,exporterRegistry:registered.exporterRegistry},
      pairing:{...roles,governed},issuerX,issuerY};
    const {status,settlement,business}=await readSettlement(client,{input,artifact,
      step:record.settlement.step,hash:record.settlement.hash,blockNumber});
    if(status!=='success')return null;
    const {config:deployment}=planSettlement(input,artifact).expected;
    return {mode,pairingId,exporter,exporterName:exporterLabel+'.'+ROOT.name,governed,settlement,
      config:{settlement,governed,lenderOwner,lenderAgent,broadcaster,business,issuerX,issuerY,
        asset:deployment.usdc,verifier:deployment.verifier}};
  };
}

module.exports={createPairingLookup};
