const v=require('viem');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const {readProvisionReceipt}=require('./provision.cjs');
const abi=v.parseAbi([
  'function allowance(address,address) view returns(uint256)',
  'function reclaimed() view returns(bool)'
]);
const uint=(x,bits)=>typeof x==='bigint'&&x>=0n&&x<1n<<BigInt(bits);

function planSandboxRecovery({pair,treasury,keeper,amount,quoteNonce,expiresAt},artifact){
  if(pair.mode!=='sandbox'||!uint(quoteNonce,256)||!uint(expiresAt,64)||!expiresAt||
    typeof amount!=='bigint'||amount<=0n||amount>MAX_INPUT)throw Error('Invalid sandbox recovery scope');
  const [governed,settlement,to,operator,from]=[pair.governed,pair.settlement,treasury,keeper,pair.config.lenderOwner]
    .map(address=>v.getAddress(address));
  if(new Set([governed,settlement,to,operator]).size!==4||
    [governed,settlement,to,operator,from].includes(v.zeroAddress)||operator===from){
    throw Error('Invalid sandbox recovery roles');
  }
  const data=v.encodeDeployData({abi:artifact.abi,bytecode:artifact.bytecode.object,
    args:[governed,settlement,to,operator,amount,quoteNonce,expiresAt]});
  return {stage:'deploy_sandbox_recovery',chainId:11155111,from,value:0n,data,
    expected:{governed,settlement,treasury:to,keeper:operator,amount,quoteNonce,expiresAt}};
}

// Provenance remains verifiable even after a successful reclaim consumes the allowance.
async function readSandboxRecoveryIdentity(client,{scope,artifact,step,hash,blockNumber}){
  const expected=planSandboxRecovery(scope,artifact);
  if(step.stage!==expected.stage||step.chainId!==expected.chainId||step.to!=null||
    !v.isAddressEqual(step.from,expected.from)||step.data!==expected.data||step.value!==0n||
    !Number.isSafeInteger(step.nonce)||step.nonce<0||typeof blockNumber!=='bigint'||blockNumber<0n)return null;
  const recovery=v.getContractAddress({from:expected.from,nonce:BigInt(step.nonce)});
  const result=await readProvisionReceipt(client,{step,hash,verifyEffect:async({receipt,blockNumber:mined})=>{
    if(mined>blockNumber||!receipt.contractAddress||!v.isAddressEqual(receipt.contractAddress,recovery))return false;
    const [original,current]=await Promise.all([
      client.getCode({address:recovery,blockNumber:mined}),client.getCode({address:recovery,blockNumber})
    ]);
    return !!original&&original!=='0x'&&original===current;
  }});
  return result.status==='success'?{recovery,...expected.expected}:null;
}

async function readSandboxRecovery(client,input){
  const verified=await readSandboxRecoveryIdentity(client,input);
  if(!verified)return null;
  const {recovery,governed,amount}=verified,{blockNumber}=input;
  const [used,allowance]=await Promise.all([
    client.readContract({address:recovery,abi,functionName:'reclaimed',blockNumber}),
    client.readContract({address:WETH,abi,functionName:'allowance',args:[governed,recovery],blockNumber})
  ]);
  return used===false&&allowance===amount?verified:null;
}

// Inputs are selected by the treasury worker from its persisted reservation.
function createRecoveryReadiness({client,deals,getDeployment,treasury,keeper,artifact,readRecovery=readSandboxRecovery}){
  const same=(a,b)=>v.isAddress(a??'')&&v.isAddress(b??'')&&v.isAddressEqual(a,b);
  return async ({row,pair})=>{
    const deal=await deals.get(row.requestId);
    if(!deal||deal.id!==row.requestId||pair.mode!=='sandbox'||deal.pairingId!==row.pairingId||
      pair.pairingId!==row.pairingId||!same(pair.exporter,row.exporter)||!same(pair.governed,row.governed)||
      !same(deal.config.governed,row.governed)||!same(deal.config.settlement,pair.settlement)||
      !same(deal.terms.recipient,row.exporter)||deal.terms.amountIn!==row.amount||
      !Number.isSafeInteger(row.expiresAt)||deal.terms.deadline!==BigInt(row.expiresAt)||
      deal.terms.advance<=0n||deal.terms.advance>1000000n)return false;
    const deployment=await getDeployment(row.requestId);
    if(!deployment)return false;
    const {number,timestamp}=await client.getBlock();
    if(typeof number!=='bigint'||typeof timestamp!=='bigint'||timestamp>=deal.terms.deadline)return false;
    const scope={pair,treasury,keeper,amount:row.amount,quoteNonce:deal.terms.nonce,expiresAt:deal.terms.deadline};
    return !!await readRecovery(client,{scope,artifact,step:deployment.step,hash:deployment.hash,blockNumber:number});
  };
}

module.exports={planSandboxRecovery,readSandboxRecoveryIdentity,readSandboxRecovery,createRecoveryReadiness};
