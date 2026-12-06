const v=require('viem');
const {isDeepStrictEqual}=require('node:util');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const {reviewWalletStep}=require('./wallet-provision.cjs');
const abi=v.parseAbi(['function transfer(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)']);

// Internal operations only: callers identify a persisted deal, not a transfer.
function createSandboxService({client,deals,lookupPairing,budget,ready,worker,sign,authorize,limits,
  review=step=>reviewWalletStep(client,{step,signer:budget.treasury,limits})}){
  async function preview(id){
    const deal=await deals.get(id);
    if(!deal||deal.id!==id||deal.chainId!==11155111)throw Error('Unknown Sepolia deal');
    const {number,timestamp}=await client.getBlock();
    const {recipient,amountIn,advance,deadline}=deal.terms;
    if(typeof number!=='bigint'||typeof timestamp!=='bigint'||deadline<=timestamp||
      deadline>BigInt(Number.MAX_SAFE_INTEGER)||amountIn<=0n||amountIn>MAX_INPUT||advance<=0n||advance>1000000n){
      throw Error('Invalid sandbox terms');
    }
    const pair=await lookupPairing(deal.pairingId,number);
    if(pair?.mode!=='sandbox'||pair.pairingId!==deal.pairingId||!v.isAddressEqual(pair.exporter,recipient)||
      !isDeepStrictEqual(pair.config,deal.config))throw Error('No verified sandbox pairing');
    const row={requestId:id,pairingId:pair.pairingId,exporter:pair.exporter,governed:pair.governed,
      amount:amountIn,expiresAt:Number(deadline)};
    if(await ready({row,pair})!==true)throw Error('Verified sandbox recovery is required before funding');
    const balance=await client.readContract({address:WETH,abi,functionName:'balanceOf',args:[budget.treasury],blockNumber:number});
    if(balance<amountIn)throw Error('Sandbox treasury has insufficient prefunded WETH');
    const step=await review({stage:'fund_sandbox',chainId:11155111,from:budget.treasury,to:WETH,value:0n,
      data:v.encodeFunctionData({abi,functionName:'transfer',args:[pair.governed,amountIn]})});
    return {row:budget.reserve(row,Number(timestamp)),step};
  }
  async function fund(id){
    const prior=budget.get(id);
    if(prior&&prior.state!=='reserved')return prior;
    const {row,step}=await preview(id);
    if(row.state!=='reserved')return row;
    if(typeof authorize!=='function'||await authorize({dealId:id,step})!==true)throw Error('Exact sandbox funding approval required');
    if(typeof sign!=='function')throw Error('Sandbox treasury signing is disabled');
    const raw=await sign(step);
    const tx=v.parseTransaction(raw);
    const signer=await v.recoverTransactionAddress({serializedTransaction:raw});
    if(tx.type!=='eip1559'||tx.chainId!==step.chainId||!v.isAddressEqual(signer,step.from)||
      !tx.to||!v.isAddressEqual(tx.to,step.to)||tx.data?.toLowerCase()!==step.data.toLowerCase()||
      (tx.value??0n)!==step.value||tx.nonce!==step.nonce||tx.gas!==step.gas||
      tx.maxFeePerGas!==step.maxFeePerGas||(tx.maxPriorityFeePerGas??0n)!==step.maxPriorityFeePerGas||
      tx.accessList?.length||step.value+tx.gas*tx.maxFeePerGas!==step.maxCost){
      throw Error('Signed sandbox funding differs from reviewed envelope');
    }
    return worker.submit(id,raw);
  }
  return {preview,fund};
}

module.exports={createSandboxService};
