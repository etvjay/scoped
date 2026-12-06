const assert=require('node:assert/strict');
const v=require('viem');
const {createSepoliaReader}=require('./chain.cjs');
const {simulateSignedClose}=require('./close-pipeline.cjs');
const {gate}=require('./execution.cjs');
const {quoteData}=require('./signing.cjs');
const blox=require('@bloxchain/contracts/abi/BasicAccount.abi.json');

const trials=[
  ['0x2345a43e6931a865c41ab389bf7a06930a41fd8bd8738467d30f9a3857784a22',false],
  ['0x315ed634740a63e11dd2f7ed39ce3eb54e600e90c5326fc7cc21d6a36a401c22',true]
];
async function main(){
  const c=createSepoliaReader(process.env.SEPOLIA_RPC_URL);
  for(const [hash,expected] of trials){
    const tx=await c.getTransaction({hash});
    const {args:[meta]}=v.decodeFunctionData({abi:blox,data:tx.input});
    const {target:settlement,executionSelector:s,executionParams:p}=meta.txRecord.params;
    const {args:[terms,,,proof]}=v.decodeFunctionData({abi:gate,data:s+p.slice(2)});
    const config={settlement,governed:tx.to,lenderAgent:meta.params.signer};
    const deal={chainId:11155111,config,terms,proof,
      quoteDigest:v.hashTypedData(quoteData({chainId:11155111,settlement,terms},0n))};
    const {from,to,value,gas,nonce,maxFeePerGas,maxPriorityFeePerGas}=tx;
    const step={from,to,value,gas,nonce,maxFeePerGas,maxPriorityFeePerGas,data:tx.input};
    const check=simulateSignedClose(c,{deal,step,blockNumber:tx.blockNumber-1n});
    if(expected)assert.equal((await check).payout,1000000n);
    else await assert.rejects(check,/internal close/);
  }
  console.log(JSON.stringify({utc:new Date().toISOString(),outerSuccessInnerDenied:'rejected',payout:'1000000'}));
}
main().catch(error=>{console.error(error.shortMessage||error.message);process.exitCode=1;});
