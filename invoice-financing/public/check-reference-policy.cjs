const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const v=require('viem');
const {createSepoliaReader}=require('./chain.cjs');
const {planLenderPolicy,prepareLenderPolicyStep}=require('./governed-policy.cjs');
const abi=require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const hashes=[
  '0xe63676630fc8698032bd6eaf7ea401a9fb7b15fa0d96b5e5b5b2ddbb216f91a2',
  '0x75e86f3162628bbee3527fb7097735998a2fe8ae62d4ad779e0391ff745314a9',
  '0x1146c72ff98fa7a1bacdf565c830790cddc37b06142ae10e5f08b855008a6606'
];
const config={chainId:11155111,lenderOwner:'0x687428a6fC5dCfE76eE602373b4960035fe2D8e3',
  lenderAgent:'0x73998522d6585F305C07A548c589F56Dc87D0d71',broadcaster:'0xC68FD5266392C40854A24C6BE376c2603B4591bD',
  governed:'0x897fd9DE50d26810109B993024a6443Cf5D4A86C',settlement:'0x7668F5048DEdBd9f60922f3c542939D76CAF4539',
  amount:100000000000000n};
async function main(){
  const rpc=createSepoliaReader(process.env.SEPOLIA_RPC_URL);
  let queue=Promise.resolve();
  const c=Object.fromEntries(['getChainId','getTransaction','readContract'].map(method=>[method,(...args)=>{
    const result=queue.then(()=>rpc[method](...args));
    queue=result.then(()=>delay(160),()=>delay(160));
    return result;
  }]));
  const plans=planLenderPolicy(config);
  const {buildMetaTxTypedData}=await import('@bloxchain/sdk');
  let previous;
  for(const [i,op] of plans.entries()){
    const tx=await c.getTransaction({hash:hashes[i]});
    const {functionName,args:[mined]}=v.decodeFunctionData({abi,data:tx.input});
    assert.ok(op.functionName===functionName,op.stage+' handler');
    assert.ok(op.executionParams===mined.txRecord.params.executionParams,op.stage+' execution parameters');
    assert.ok(op.operationType===mined.txRecord.params.operationType,op.stage+' operation');
    assert.ok(op.executionSelector===mined.txRecord.params.executionSelector,op.stage+' selector');
    const output=await prepareLenderPolicyStep(c,{
      config,stage:op.stage,blockNumber:tx.blockNumber-1n,
      innerGas:mined.txRecord.params.gasLimit,maxGasPrice:mined.params.maxGasPrice,deadline:mined.params.deadline
    });
    const deltas=['params','txRecord'].flatMap(section=>Object.keys(mined[section]).filter(key=>
      !require('node:util').isDeepStrictEqual(output.unsigned[section][key],mined[section][key])).map(key=>section+'.'+key));
    if(previous?.tx.blockNumber===tx.blockNumber){
      assert.ok(previous.tx.transactionIndex<tx.transactionIndex,'Unexpected same-block operation ordering');
      assert.equal(output.unsigned.params.nonce,previous.mined.params.nonce);
      assert.equal(mined.params.nonce,previous.mined.params.nonce+1n);
      assert.ok(deltas.every(field=>['params.nonce','txRecord.releaseTime'].includes(field)));
      assert.equal(v.hashTypedData(buildMetaTxTypedData(mined,config.governed,11155111,
        output.typedData.domain.version)),mined.message);
    }else{
      assert.ok(output.message===mined.message,op.stage+' SDK digest: '+deltas.join(', '));
    }
    assert.ok(v.isAddressEqual(await v.recoverAddress({hash:mined.message,signature:mined.signature}),config.lenderOwner));
    previous={tx,mined};
  }
  console.log(JSON.stringify({utc:new Date().toISOString(),policyOperations:3,sdkDigest:'matched',
    lastBlock:String(previous.tx.blockNumber),lastSignerNonce:String(previous.mined.params.nonce)}));
}
main().catch(error=>{console.error(error.shortMessage||error.message);process.exitCode=1;});
