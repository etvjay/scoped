const v=require('viem');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const {readProvisionReceipt}=require('./provision.cjs');
const USDC='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const ROUTER='0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E';
const QUOTER='0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3';
const VERIFIER='0x668548386f06431C4cc4268e5Da0f66984807971';
const FEE=500;
const priceAbi=v.parseAbi([
  'struct Input { address tokenIn; address tokenOut; uint256 amountIn; uint24 fee; uint160 sqrtPriceLimitX96; }',
  'function quoteExactInputSingle(Input) returns(uint256,uint160,uint32,uint256)'
]);
const FIELD=21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const identityAbi=v.parseAbi(['function business() view returns(uint256)']);

// Both records must already have been verified by provisioning against chain state.
function planSettlement({namespace,pairing,issuerX,issuerY,verifier=VERIFIER},artifact){
  if(pairing.chainId!==11155111)throw Error('Expected Sepolia');
  const from=v.getAddress(namespace.exporterOwner);
  if(!v.isAddressEqual(from,pairing.exporter)||from===v.zeroAddress)throw Error('Wrong exporter for pairing');
  const [governed,lenderSigner]=[pairing.governed,pairing.lenderOwner].map(address=>v.getAddress(address));
  if(governed===v.zeroAddress||lenderSigner===v.zeroAddress||governed===lenderSigner||governed===from){
    throw Error('Invalid governed pairing');
  }
  if(![issuerX,issuerY].every(x=>typeof x==='bigint'&&x>0n&&x<FIELD))throw Error('Invalid issuer coordinates');
  const config={registry:v.zeroAddress,subregistry:v.zeroAddress,controller:v.zeroAddress,payout:from,
    governed,lenderSigner,verifier:v.getAddress(verifier),router:ROUTER,weth:WETH,usdc:USDC,fee:FEE,issuerX,issuerY,maxInput:MAX_INPUT};
  const data=v.encodeDeployData({abi:artifact.abi,bytecode:artifact.bytecode.object,args:[namespace,config]});
  return {stage:'deploy_settlement',chainId:11155111,from,value:0n,data,expected:{namespace,config}};
}

async function previewMarketQuote(client,{blockNumber,amountIn,advance}){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  if(typeof blockNumber!=='bigint'||blockNumber<0n||typeof amountIn!=='bigint'||amountIn<=0n||amountIn>MAX_INPUT||
    typeof advance!=='bigint'||advance<=0n||advance>=1n<<64n)throw Error('Invalid market quote amounts');
  const {result:[estimatedOutput]}=await client.simulateContract({address:QUOTER,abi:priceAbi,
    functionName:'quoteExactInputSingle',args:[{tokenIn:WETH,tokenOut:USDC,amountIn,fee:FEE,sqrtPriceLimitX96:0n}],blockNumber});
  if(estimatedOutput<advance)throw Error('Market output is below the signed advance');
  return {blockNumber,amountIn,estimatedOutput,minimumOutput:advance,surplus:estimatedOutput-advance};
}

// Only use the backend's original reviewed deployment and trusted artifact.
async function readSettlementDeployment(client,{input,artifact,step,hash,blockNumber}){
  const expected=planSettlement(input,artifact);
  if(step.stage!==expected.stage||step.chainId!==expected.chainId||step.to!=null||
    !v.isAddressEqual(step.from,expected.from)||step.data!==expected.data||step.value!==0n||
    !Number.isSafeInteger(step.nonce)||step.nonce<0||typeof blockNumber!=='bigint'||blockNumber<0n){
    return {status:'blocked'};
  }
  const settlement=v.getContractAddress({from:expected.from,nonce:BigInt(step.nonce)});
  const authority=v.getContractAddress({from:settlement,nonce:1n});
  const {exporterLabel,exporterRegistry}=input.namespace;
  const business=BigInt(v.keccak256(v.encodeAbiParameters(
    v.parseAbiParameters('uint256,address,string,address,address,address'),
    [11155111n,authority,exporterLabel,exporterRegistry,expected.from,expected.from]
  )))%FIELD;
  const result=await readProvisionReceipt(client,{step,hash,verifyEffect:async({receipt,blockNumber:mined})=>{
    if(mined>blockNumber||!receipt.contractAddress||!v.isAddressEqual(receipt.contractAddress,settlement))return false;
    const [original,current,actual]=await Promise.all([
      client.getCode({address:settlement,blockNumber:mined}),client.getCode({address:settlement,blockNumber}),
      client.readContract({address:settlement,abi:identityAbi,functionName:'business',blockNumber})
    ]);
    return !!original&&original!=='0x'&&original===current&&actual===business;
  }});
  return result.status==='success'?{status:result.status,settlement,business}:{status:result.status};
}

module.exports={USDC,planSettlement,previewMarketQuote,readSettlementDeployment};
