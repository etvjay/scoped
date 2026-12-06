const v=require('viem');
const {WETH}=require('./funding.cjs');
const {readWethTransfer}=require('./chain.cjs');
const {readCloseResult}=require('./execution.cjs');
const abi=v.parseAbi(['function transfer(address,uint256) returns(bool)']);
const reclaimAbi=v.parseAbi(['event Reclaimed(uint256 indexed quoteNonce,address indexed governed,address indexed treasury,uint256 amount)']);

// Internal worker only. The pairing lookup must verify the isolated account and
// its policy independently. Never take a signed treasury transaction from the API.
function sandboxTreasury({budget,client,lookupPairing,verifyRecoveryReady,lookupRecovery,lookupExecution,maxNetworkFee,now=()=>Math.floor(Date.now()/1000)}){
  if(typeof maxNetworkFee!=='bigint'||maxNetworkFee<=0n)throw Error('Invalid treasury fee budget');
  function get(id){
    const row=budget.get(id);
    if(!row)throw Error('Unknown sandbox reservation');
    return row;
  }
  async function submit(id,serializedTransaction){
    const row=get(id);
    if(row.state!=='reserved')return row;
    const pair=await lookupPairing(row.pairingId);
    if(pair?.mode!=='sandbox'||pair.pairingId!==row.pairingId||
      !v.isAddressEqual(pair.exporter,row.exporter)||!v.isAddressEqual(pair.governed,row.governed)){
      throw Error('Sandbox pairing is not verified');
    }
    if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
    const tx=v.parseTransaction(serializedTransaction);
    const signer=await v.recoverTransactionAddress({serializedTransaction});
    const expected=v.encodeFunctionData({abi,functionName:'transfer',args:[row.governed,row.amount]});
    if(!v.isAddressEqual(signer,budget.treasury)||tx.type!=='eip1559'||tx.chainId!==11155111||
      !tx.to||!v.isAddressEqual(tx.to,WETH)||(tx.value??0n)!==0n||tx.data!==expected||
      !tx.gas||!tx.maxFeePerGas||tx.gas*tx.maxFeePerGas>maxNetworkFee||
      (tx.maxPriorityFeePerGas??0n)>tx.maxFeePerGas||tx.accessList?.length){
      throw Error('Unexpected sandbox funding transaction');
    }
    if(typeof verifyRecoveryReady!=='function'||await verifyRecoveryReady({row,pair})!==true){
      throw Error('Verified sandbox recovery is required before funding');
    }
    const hash=v.keccak256(serializedTransaction);
    let pending;
    try{
      pending=budget.beginFunding(id,now(),{hash,nonce:tx.nonce});
    }catch(error){
      const latest=get(id);
      if(latest.state!=='reserved')return latest;
      throw error;
    }
    // Journal before I/O. Even if we crash before sending, never issue a new
    // transfer or release this reservation without proving the original outcome.
    try{await client.sendRawTransaction({serializedTransaction});}
    catch{return pending;}
    return get(id);
  }
  async function reconcile(id){
    const row=get(id);
    if(row.state!=='funding_unknown'||!row.pendingFundingHash)return row;
    let receipt;
    try{
      receipt=await readWethTransfer(client,{hash:row.pendingFundingHash,
        from:budget.treasury,to:row.governed,amount:row.amount});
    }catch{return get(id);}
    try{return budget.confirmFunding(id,receipt);}
    catch(error){
      const latest=get(id);
      if(latest.fundingHash===row.pendingFundingHash)return latest;
      throw error;
    }
  }
  async function reconcileReclaim(id,hash){
    const row=get(id);
    if(row.state==='reclaimed'&&row.reclaimHash===hash)return row;
    if(row.state!=='funded'||!v.isHash(hash)||!row.fundingHash||!lookupRecovery)throw Error('Reclaim unavailable');
    // Must be a verified immutable recovery deployment associated with this reservation.
    const scope=await lookupRecovery(row);
    if(!scope||scope.expiresAt!==BigInt(row.expiresAt))throw Error('Reclaim scope mismatch');
    const [transfer,receipt,tx,original]=await Promise.all([
      readWethTransfer(client,{hash,from:row.governed,to:budget.treasury,amount:row.amount}),
      client.getTransactionReceipt({hash}),client.getTransaction({hash}),client.getTransactionReceipt({hash:row.fundingHash})
    ]);
    if(tx.hash!==hash||!tx.to||!v.isAddressEqual(tx.to,scope.recovery)||!v.isAddressEqual(tx.from,scope.keeper)||
      tx.input!==v.toFunctionSelector('reclaim()')||tx.value!==0n||transfer.blockNumber<=original.blockNumber||
      transfer.blockNumber!==receipt.blockNumber)throw Error('Unexpected sandbox recovery transaction');
    const block=await client.getBlock({blockNumber:transfer.blockNumber});
    if(block.timestamp<scope.expiresAt||block.timestamp>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Reclaim expiry not reached');
    const events=v.parseEventLogs({abi:reclaimAbi,eventName:'Reclaimed',logs:receipt.logs.filter(x=>v.isAddressEqual(x.address,scope.recovery))});
    const args=events[0]?.args;
    if(events.length!==1||args.quoteNonce!==scope.quoteNonce||!v.isAddressEqual(args.governed,row.governed)||
      !v.isAddressEqual(args.treasury,budget.treasury)||args.amount!==row.amount)throw Error('Unexpected sandbox recovery effect');
    try{return budget.confirmReclaim(id,transfer,Number(block.timestamp));}
    catch(error){
      const latest=get(id);
      if(latest.state==='reclaimed'&&latest.reclaimHash===hash)return latest;
      throw error;
    }
  }
  async function reconcileSpend(id){
    const row=get(id);
    if(row.state==='spent')return row;
    if(row.state!=='funded'||!row.fundingHash||!lookupExecution)throw Error('Sandbox spend unavailable');
    const expected=await lookupExecution(row);
    if(!expected||!v.isAddressEqual(expected.governed,row.governed)||expected.amountIn!==row.amount||
      typeof expected.advance!=='bigint'||expected.advance<=0n||expected.advance>1000000n)throw Error('Sandbox close scope mismatch');
    const outcome=await readCloseResult(client,expected);
    if(outcome.state!=='confirmed')return row;
    const [spend,funding]=await Promise.all([
      readWethTransfer(client,{hash:expected.hash,from:row.governed,to:expected.settlement,amount:row.amount}),
      client.getTransactionReceipt({hash:row.fundingHash})
    ]);
    if(spend.blockNumber!==outcome.blockNumber||spend.blockNumber<=funding.blockNumber){
      throw Error('Sandbox spend is not tied to the funded close');
    }
    try{return budget.markSpent(id);}
    catch(error){
      const latest=get(id);
      if(latest.state==='spent')return latest;
      throw error;
    }
  }
  return {submit,reconcile,reconcileReclaim,reconcileSpend};
}

module.exports={sandboxTreasury};
