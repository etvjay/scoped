const v=require('viem');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const abi=v.parseAbi(['function allowance(address,address) view returns(uint256)','function balanceOf(address) view returns(uint256)']);
const same=(a,b)=>!!a&&!!b&&v.isAddressEqual(a,b);

function verifiedFundingFor({client,lookupPairing,budget}){
  return async ({deal,blockNumber})=>{
    if(deal.chainId!==11155111||await client.getChainId()!==11155111||typeof blockNumber!=='bigint'||blockNumber<0n)return false;
    const {governed,settlement}=deal.config, {recipient,amountIn,advance,deadline}=deal.terms;
    const pair=await lookupPairing(deal.id,blockNumber,deal);
    if(!pair||!same(pair.governed,governed)||!same(pair.settlement,settlement)||!same(pair.exporter,recipient)||
      typeof amountIn!=='bigint'||amountIn<=0n||amountIn>MAX_INPUT||typeof advance!=='bigint'||advance<=0n)return false;
    if(pair.mode==='sandbox'){
      const row=budget?.get(pair.reservationId);
      if(!row||row.state!=='funded'||row.pairingId!==pair.pairingId||!same(row.governed,governed)||
        !same(row.exporter,recipient)||row.amount!==amountIn||BigInt(row.expiresAt)!==deadline||advance>1000000n)return false;
    }else if(pair.mode!=='byo')return false;
    const read=(functionName,args)=>client.readContract({address:WETH,abi,functionName,args,blockNumber});
    const [allowance,balance]=await Promise.all([read('allowance',[governed,settlement]),read('balanceOf',[governed])]);
    return allowance===amountIn&&balance>=amountIn;
  };
}

module.exports={verifiedFundingFor};
