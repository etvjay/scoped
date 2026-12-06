const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const v=require('viem');
const {createSepoliaReader,readWethTransfer}=require('./chain.cjs');
const {readCloseResult}=require('./execution.cjs');
const {prepareCloseAuthorization,completeCloseAuthorization}=require('./close-authorization.cjs');
const {openBudget}=require('./funding.cjs');
const {sandboxTreasury}=require('./treasury.cjs');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {renderReceipt}=require('./receipt-view.cjs');
const gate=require('../../out/InvoiceClose.sol/InvoiceClose.json').abi;
const blox=require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const denied='0x2345a43e6931a865c41ab389bf7a06930a41fd8bd8738467d30f9a3857784a22';
const settled='0x315ed634740a63e11dd2f7ed39ce3eb54e600e90c5326fc7cc21d6a36a401c22';
const settlement='0x7668F5048DEdBd9f60922f3c542939D76CAF4539';
const governed='0x897fd9DE50d26810109B993024a6443Cf5D4A86C';
const recipient='0x687428a6fC5dCfE76eE602373b4960035fe2D8e3';
const requester='0x73998522d6585F305C07A548c589F56Dc87D0d71';
const broadcaster='0xC68FD5266392C40854A24C6BE376c2603B4591bD';
const rotationHash='0xe4a56c745421f3e3cd93609feda77c80ff3b960a3ce9bb506a9a407d9b767e54';
const pool='0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1';
const swapAbi=v.parseAbi(['event Swap(address indexed sender,address indexed recipient,int256 amount0,int256 amount1,uint160 sqrtPriceX96,uint128 liquidity,int24 tick)']);
const proofType=v.parseAbiParameters('(uint256[2] a,uint256[2][2] b,uint256[2] c,uint256[9] signals)');
async function main(){
  const rpc=createSepoliaReader(process.env.SEPOLIA_RPC_URL);
  let queue=Promise.resolve();
  const methods=['getChainId','getBlock','getBlockNumber','getTransaction','getTransactionReceipt','readContract'];
  const client=Object.fromEntries(methods.map(method=>[method,(...args)=>{
    const result=queue.then(()=>rpc[method](...args));
    queue=result.then(()=>delay(160),()=>delay(160));
    return result;
  }]));
  const tx=await client.getTransaction({hash:settled});
  const {args:[meta]}=v.decodeFunctionData({abi:blox,data:tx.input});
  const {executionSelector,executionParams}=meta.txRecord.params;
  const {args:[terms,lenderSignature,acceptance,proof]}=v.decodeFunctionData({abi:gate,data:executionSelector+executionParams.slice(2)});
  const quote=await client.readContract({address:settlement,abi:gate,functionName:'quoteDigest',args:[terms],blockNumber:12281470n});
  const expected={governed,settlement,recipient,requester,broadcaster,quote,tag:proof.signals[0],
    advance:1000000n,quoteNonce:terms.nonce};
  const authorization=await prepareCloseAuthorization(client,{
    deal:{chainId:11155111,terms,quoteDigest:quote,lenderSignature,proof,config:{
      settlement,governed,lenderOwner:recipient,lenderAgent:requester,broadcaster,
      issuerX:proof.signals[2],issuerY:proof.signals[3],business:proof.signals[4],
      asset:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',verifier:'0x668548386f06431C4cc4268e5Da0f66984807971'
    }},acceptance,blockNumber:12281469n,innerGas:meta.txRecord.params.gasLimit,maxGasPrice:meta.params.maxGasPrice
  });
  for(const field of ['params','data','message'])assert.deepEqual(authorization.unsigned[field],meta[field],field);
  const signed=await completeCloseAuthorization(authorization,meta.signature);
  const {args:[recreated]}=v.decodeFunctionData({abi:blox,data:signed.data});
  // The view populates releaseTime from its block. Bloxchain's signed record
  // intentionally includes only txId, execution params and payment.
  const withoutReleaseTime=({txRecord:{releaseTime,...record},...rest})=>({...rest,txRecord:record});
  assert.ok(require('node:util').isDeepStrictEqual(withoutReleaseTime(recreated),withoutReleaseTime(meta)),
    'Rebuilt envelope differs from mined envelope beyond unsigned releaseTime');
  assert.equal(signed.from,broadcaster);
  await assert.rejects(completeCloseAuthorization(authorization,'0x'),/signature/i);
  const a=await readCloseResult(client,{...expected,hash:denied});
  const b=await readCloseResult(client,{...expected,hash:settled});
  assert.deepEqual(a,{hash:denied,state:'denied',internalId:4n,bloxStatus:6,blockNumber:12281469n});
  assert.deepEqual(b,{hash:settled,state:'confirmed',internalId:5n,bloxStatus:5,blockNumber:12281470n,payout:1000000n});
  if(process.argv[2]==='--receipt-html'){
    const [oldTx,rotation,close,denial]=await Promise.all([
      client.getTransaction({hash:denied}),client.getTransactionReceipt({hash:rotationHash}),
      client.getTransactionReceipt({hash:settled}),client.getTransactionReceipt({hash:denied})
    ]);
    const {args:[oldMeta]}=v.decodeFunctionData({abi:blox,data:oldTx.input});
    const p=oldMeta.txRecord.params;
    const {args:[oldTerms,oldLender,,oldProof]}=v.decodeFunctionData({abi:gate,data:p.executionSelector+p.executionParams.slice(2)});
    assert.deepEqual(oldTerms,terms);
    assert.deepEqual(oldLender,lenderSignature);
    assert.deepEqual(oldProof,proof);
    assert.equal(rotation.status,'success');
    assert.equal(rotation.blockNumber,12281468n);
    assert.equal(rotation.blockHash,(await client.getBlock({blockNumber:rotation.blockNumber})).hash);
    const delegate=blockNumber=>client.readContract({address:settlement,abi:gate,functionName:'currentDelegate',blockNumber});
    const [oldDelegate,newDelegate]=await Promise.all([delegate(12281466n),delegate(rotation.blockNumber)]);
    assert.notEqual(oldDelegate,v.zeroAddress);
    assert.notEqual(newDelegate,v.zeroAddress);
    assert.equal(await delegate(b.blockNumber),newDelegate);
    const transfers=v.parseAbi(['event Transfer(address indexed from,address indexed to,uint256 value)']);
    const usdc='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
    const payouts=v.parseEventLogs({abi:transfers,logs:denial.logs.filter(x=>v.isAddressEqual(x.address,usdc))});
    assert.ok(!payouts.some(x=>v.isAddressEqual(x.args.to,recipient)));
    const swaps=v.parseEventLogs({abi:swapAbi,logs:close.logs.filter(x=>v.isAddressEqual(x.address,pool))});
    assert.equal(swaps.length,1);
    const {amount0,amount1}=swaps[0].args;
    assert.equal(amount1,terms.amountIn);
    assert.ok(-amount0>=b.payout);
    console.log(renderReceipt({quote,proofDigest:v.keccak256(v.encodeAbiParameters(proofType,[proof])),
      settlement,governed,oldDelegate,newDelegate,rotation:{hash:rotationHash,blockNumber:rotation.blockNumber},
      denied:a,settled:b,swap:{pool,input:amount1,output:-amount0}}));
    return;
  }
  const mismatch=await readCloseResult(client,{...expected,hash:settled,advance:999999n});
  assert.equal(mismatch.state,'unverified');
  const fundingHash='0x77b7b352a43eef3c112336879ddc5666cd1aa6151149da82f7f08f48b800ef2e';
  // Isolated local ledger for historical reads; this never signs or sends a funding transaction.
  const dir=mkdtempSync(join(tmpdir(),'reference-spend-'));
  const budget=openBudget({file:join(dir,'budget.db'),cap:terms.amountIn,treasury:recipient,cooldownSeconds:120});
  try{
    budget.reserve({requestId:'reference',pairingId:'reference',exporter:recipient,governed,amount:terms.amountIn,expiresAt:200},100);
    budget.beginFunding('reference',101);
    budget.confirmFunding('reference',await readWethTransfer(client,
      {hash:fundingHash,from:recipient,to:governed,amount:terms.amountIn}));
    let hash=denied;
    const treasury=sandboxTreasury({budget,client,maxNetworkFee:1n,
      lookupExecution:async()=>({...expected,hash,amountIn:terms.amountIn})});
    assert.equal((await treasury.reconcileSpend('reference')).state,'funded');
    hash=settled;
    assert.equal((await treasury.reconcileSpend('reference')).state,'spent');
    assert.equal(budget.committed(),terms.amountIn);
  }finally{budget.close();rmSync(dir,{recursive:true});}
  console.log(JSON.stringify({utc:new Date().toISOString(),denied:a,settled:b,mismatch:mismatch.state,sdkEnvelope:'matched',
    historicalBudget:'spent and retained'},
    (_,x)=>typeof x==='bigint'?String(x):x));
}
main().catch(e=>{console.error(e.shortMessage||e.message);process.exitCode=1;});
