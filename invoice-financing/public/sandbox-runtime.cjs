const {isDeepStrictEqual}=require('node:util');
const {isAddressEqual}=require('viem');
const {WETH}=require('./funding.cjs');
const {parseAbi}=require('viem');
const {createSandboxService}=require('./sandbox-service.cjs');
const {sandboxTreasury}=require('./treasury.cjs');
const {readLenderPolicy}=require('./governed-policy.cjs');
const {createRecoveryReadiness,readSandboxRecoveryIdentity}=require('./recovery-plan.cjs');

const abi=parseAbi(['function allowance(address,address) view returns(uint256)']);
const same=(a,b)=>!!a&&!!b&&isAddressEqual(a,b);

// This is an operator service, never an endpoint that takes signed treasury bytes
// from a participant. Sandbox cap and write-ahead journal share one budget DB.
function createSandboxRuntime({client,budget,deals,journal,lookupPairing,keeper,artifact,getDeployment,
  limits,authorize,sign,now,readPolicy=readLenderPolicy,readRecovery}){
  const {treasury}=budget;
  const recoveryReady=createRecoveryReadiness({client,deals,getDeployment,treasury,keeper,artifact,readRecovery});
  async function ready({row,pair}){
    const {number}=await client.getBlock();
    const verified=await lookupPairing(row.pairingId,number);
    if(verified?.mode!=='sandbox'||!isDeepStrictEqual(verified.config,pair.config)||
      !same(verified.exporter,row.exporter)||!same(verified.governed,row.governed)||
      !await readPolicy(client,verified.config,number))return false;
    const allowance=await client.readContract({address:WETH,abi,functionName:'allowance',blockNumber:number,
      args:[verified.governed,verified.settlement]});
    return allowance===row.amount&&await recoveryReady({row,pair:verified});
  }
  async function savedDeal(row){
    const deal=await deals.get(row.requestId);
    if(deal?.chainId!==11155111||deal.pairingId!==row.pairingId||
      !same(deal.config.governed,row.governed)||!same(deal.terms.recipient,row.exporter)||
      deal.terms.amountIn!==row.amount||deal.terms.deadline!==BigInt(row.expiresAt))return null;
    return deal;
  }
  const worker=sandboxTreasury({client,budget,maxNetworkFee:limits.maxCost,now,verifyRecoveryReady:ready,
    lookupPairing:async id=>lookupPairing(id,(await client.getBlock()).number),
    async lookupExecution(row){
      const deal=await savedDeal(row),attempt=journal.get(row.requestId);
      if(!deal||!attempt||attempt.quoteDigest!==deal.quoteDigest||!same(attempt.broadcaster,deal.config.broadcaster))return null;
      const {governed,settlement,lenderAgent:requester,broadcaster}=deal.config;
      const {recipient,advance,nonce:quoteNonce,amountIn}=deal.terms;
      return {hash:attempt.hash,governed,settlement,requester,broadcaster,recipient,advance,quoteNonce,amountIn,
        tag:deal.proof.signals[0],quote:deal.quoteDigest};
    },
    async lookupRecovery(row){
      const deal=await savedDeal(row),deployment=await getDeployment(row.requestId);
      if(!deal||!deployment)return null;
      // Expiry or revocation of the tenant ENS name must not strand already funded WETH.
      const pair={mode:'sandbox',governed:row.governed,settlement:deal.config.settlement,config:deal.config};
      const scope={pair,treasury,keeper,amount:row.amount,quoteNonce:deal.terms.nonce,expiresAt:deal.terms.deadline};
      return readSandboxRecoveryIdentity(client,{scope,artifact,step:deployment.step,hash:deployment.hash,
        blockNumber:(await client.getBlock()).number});
    }
  });
  const {preview,fund}=createSandboxService({client,deals,lookupPairing,budget,ready,worker,sign,authorize,limits});
  const {reconcile,reconcileSpend,reconcileReclaim}=worker;
  return {preview,fund,reconcile,reconcileSpend,reconcileReclaim};
}

module.exports={createSandboxRuntime};
