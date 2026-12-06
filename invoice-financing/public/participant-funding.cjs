const {isDeepStrictEqual}=require('node:util');
const {isAddressEqual,parseAbi}=require('viem');
const {WETH,MAX_INPUT,planOwnFunding}=require('./funding.cjs');
const {planLenderPolicy,readLenderPolicy}=require('./governed-policy.cjs');
const {reviewWalletStep}=require('./wallet-provision.cjs');
const {readOpen}=require('./sepolia-agent-reader.cjs');

const token=parseAbi(['function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)']);

async function planParticipantFunding({client,deal,lookupPairing,limits,budget,sandboxCap,verifiedFunding,
  readPolicy=readLenderPolicy,review=step=>reviewWalletStep(client,{step,signer:step.from,limits})}){
  if(deal.chainId!==11155111||await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const {number:blockNumber,timestamp}=await client.getBlock();
  if(typeof blockNumber!=='bigint'||typeof timestamp!=='bigint')throw Error('Expected pinned funding block');
  const {recipient,amountIn,advance,deadline}=deal.terms,{governed,settlement,lenderOwner}=deal.config;
  const pair=await lookupPairing(deal.pairingId,blockNumber);
  if(!pair||pair.pairingId!==deal.pairingId||!isAddressEqual(pair.exporter,recipient)||
    !isDeepStrictEqual(pair.config,deal.config)||typeof amountIn!=='bigint'||amountIn<=0n||amountIn>MAX_INPUT){
    throw Error('No verified pairing for exporter');
  }
  const result=(state,details)=>({state,mode:pair.mode,blockNumber,...details});
  if(pair.mode==='sandbox'){
    if(!budget||typeof sandboxCap!=='bigint')return result('sandbox_unavailable');
    const row=budget.get(deal.id);
    if(row){
      if(row.requestId!==deal.id||row.pairingId!==deal.pairingId||!isAddressEqual(row.exporter,recipient)||
        !isAddressEqual(row.governed,governed)||row.amount!==amountIn||BigInt(row.expiresAt)!==deadline){
        throw Error('Sandbox reservation does not match the reviewed deal');
      }
      if(row.state==='funded'&&deadline>timestamp&&await readOpen(client,deal,blockNumber)&&
        await verifiedFunding?.({deal,blockNumber})===true){
        return result('ready',{hash:row.fundingHash});
      }
      return result(row.state,{hash:row.reclaimHash??row.fundingHash??row.pendingFundingHash,expired:deadline<=timestamp});
    }
    if(deadline<=timestamp)return result('quote_expired');
    if(!await readOpen(client,deal,blockNumber))return result('deal_consumed');
    if(typeof advance!=='bigint'||advance<=0n||advance>1000000n)throw Error('Invalid sandbox advance');
    return result(budget.committed()+amountIn>sandboxCap?'sandbox_exhausted':'sandbox_approval_required');
  }
  if(pair.mode!=='byo')throw Error('Unrecognized funding mode');
  if(deadline<=timestamp)return result('quote_expired');
  if(!await readOpen(client,deal,blockNumber))return result('deal_consumed');
  if(await readPolicy(client,deal.config,blockNumber)!==true)return result('policy_required');
  const read=(functionName,args)=>client.readContract({address:WETH,abi:token,functionName,args,blockNumber});
  const [allowance,balance,ownerBalance]=await Promise.all([
    read('allowance',[governed,settlement]),read('balanceOf',[governed]),read('balanceOf',[lenderOwner])
  ]);
  if(![allowance,balance,ownerBalance].every(x=>typeof x==='bigint'&&x>=0n))throw Error('Could not read WETH funding state');
  if(allowance!==amountIn){
    const [,,operation]=planLenderPolicy({...deal.config,chainId:11155111,amount:amountIn});
    return result('allowance_required',{allowance,operation});
  }
  if(balance>=amountIn)return result('ready',{balance,allowance});
  const missing=amountIn-balance;
  const make=amount=>planOwnFunding({chainId:11155111,lenderOwner,governed,amount});
  if(ownerBalance<missing){
    const [step]=make(missing-ownerBalance);
    return result('wrap_required',{step:await review({...step,stage:'wrap_weth'})});
  }
  const [,step]=make(missing);
  return result('transfer_required',{step:await review({...step,stage:'transfer_weth'})});
}

module.exports={planParticipantFunding};
