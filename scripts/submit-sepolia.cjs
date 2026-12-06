const chainId=11155111;
const hashPattern=/^0x[0-9a-f]{64}$/i;

// The caller must authorize this exact request before providing a signing wallet.
async function submitSepolia({publicClient,wallet,request,emit=()=>{}}) {
  if (await publicClient.getChainId()!==chainId || wallet.chain?.id!==chainId ||
      await wallet.getChainId()!==chainId) throw new Error('Expected Ethereum Sepolia');
  const {to,data,value,gas,maxFeePerGas,maxPriorityFeePerGas,nonce}=request;
  if (!/^0x[0-9a-f]{40}$/i.test(to) || !/^0x(?:[0-9a-f]{2}){4,}$/i.test(data) ||
      ![value,gas,maxFeePerGas,maxPriorityFeePerGas].every(v=>typeof v==='bigint'&&v>=0n) ||
      gas===0n || maxFeePerGas===0n || maxPriorityFeePerGas>maxFeePerGas ||
      !Number.isSafeInteger(nonce) || nonce<0) throw new Error('Invalid bounded contract transaction');
  const transactionId=await wallet.sendTransaction({
    chain:wallet.chain,to,data,value,gas,maxFeePerGas,maxPriorityFeePerGas,nonce
  });
  if (!hashPattern.test(transactionId)) throw new Error('Submission outcome unknown; inspect the sender nonce before retrying');
  const event={chainId,transactionId,explorer:'https://sepolia.etherscan.io/tx/'+transactionId};
  emit({...event,state:'submitted'});
  let receipt;
  try {
    receipt=await publicClient.waitForTransactionReceipt({hash:transactionId,timeout:60000,checkReplacement:false});
  } catch {
    emit({...event,state:'unverified'});
    throw new Error('Receipt unverified; do not retry submission');
  }
  emit({...event,state:receipt.status,block:receipt.blockNumber.toString()});
  if (receipt.status!=='success') throw new Error('Sepolia transaction reverted');
  return receipt;
}

module.exports={submitSepolia};
