const {openCloseJournal}=require('./close-journal.cjs');
const {keccak256}=require('viem');

function main([dealId,delegate,...extra]){
  if(!dealId||!delegate||extra.length)throw Error('Expected deal ID and delegate');
  const journal=openCloseJournal(process.env.INVOICE_CLOSE_DB??'');
  try{
    const draft=journal.getDraft(dealId,delegate);
    if(!draft)throw Error('No close review found');
    const {hash,quoteDigest,step}=draft;
    const {chainId,nonce,from,to,value,gas,maxFeePerGas,maxPriorityFeePerGas,maxCost}=step;
    const output={network:'Sepolia',chainId,dealId,delegate:draft.delegate,quoteDigest,hash,
      signer:from,target:to,nonce,calldataDigest:keccak256(step.data),valueWei:value,
      gas,maxFeePerGasWei:maxFeePerGas,maxPriorityFeePerGasWei:maxPriorityFeePerGas,maxCostWei:maxCost};
    console.log(JSON.stringify(output,(_,x)=>typeof x==='bigint'?String(x):x,2));
  }finally{journal.close();}
}

if(require.main===module){
  try{main(process.argv.slice(2));}
  catch{console.error('Close review unavailable; check INVOICE_CLOSE_DB, deal ID and delegate.');process.exitCode=1;}
}
