const {parseAbi,encodeFunctionData,getAddress,keccak256,toHex}=require('viem');

const WETH='0xfff9976782d46cc05630d1f6ebab18b2324d6b14';
const USDC='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const ROUTER='0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E';
const QUOTER='0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3';
const routerAbi=parseAbi([
  'function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96) params) payable returns (uint256)',
  'function multicall(uint256 deadline,bytes[] data) payable returns (bytes[])'
]);
const quoterAbi=parseAbi(['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) params) returns (uint256,uint160,uint32,uint256)']);
const factoryAbi=parseAbi(['function cloneBlox(address initialOwner,address broadcaster,address recovery,uint256 timeLockPeriodSec) returns (address)']);
const guardAbi=parseAbi([
  'error NoPermission()',
  'function executeWithTimeLock(address target,uint256 value,bytes4 functionSelector,bytes params,uint256 gasLimit,bytes32 operationType) returns (uint256)',
  'function approveTimeLockExecution(uint256 txId) returns (uint256)'
]);

async function buildPlan(client,kind,config) {
  if (await client.getChainId()!==11155111) throw new Error('Expected Sepolia');
  const from=getAddress(config.from);
  let to,data,value=0n,details,gas;
  if (kind==='uniswap') {
    value=BigInt(config.amountWei);
    if (value<=0n||value>10n**16n) throw new Error('Expected at most 0.01 test ETH');
    const block=await client.getBlock();
    const deadline=block.timestamp+600n;
    const common={tokenIn:WETH,tokenOut:USDC,amountIn:value,sqrtPriceLimitX96:0n};
    const quotes=await Promise.allSettled([500,3000,10000].map(async fee=>{
      const {result:[amountOut]}=await client.simulateContract({address:QUOTER,abi:quoterAbi,
        functionName:'quoteExactInputSingle',args:[{...common,fee}],blockNumber:block.number});
      return {fee,amountOut};
    }));
    const best=quotes.flatMap(q=>q.status==='fulfilled'?[q.value]:[])
      .reduce((a,b)=>!a||b.amountOut>a.amountOut?b:a,null);
    const minOut=best?best.amountOut*99n/100n:0n;
    if (!minOut) throw new Error('No usable WETH/USDC quote on Sepolia');
    const swap=encodeFunctionData({abi:routerAbi,functionName:'exactInputSingle',
      args:[{...common,fee:best.fee,recipient:from,amountOutMinimum:minOut}]});
    to=ROUTER;
    data=encodeFunctionData({abi:routerAbi,functionName:'multicall',args:[deadline,[swap]]});
    details={amountOut:best.amountOut.toString(),minOut:minOut.toString(),
      feeTier:best.fee,deadline:deadline.toString(),tokenOut:USDC};
  } else if (kind==='bloxchain-mint') {
    const book=require('@bloxchain/contracts/official-deployed-addresses.json');
    const net=book.networks.sepolia;
    if (net.status!=='official'||net.catalog!==book.catalog.id) throw new Error('No official Sepolia mint');
    const factory=book.catalog.contracts.BasicFactory;
    to=getAddress(factory.address);
    const broadcaster=getAddress(config.broadcaster), recovery=getAddress(config.recovery);
    if (new Set([from,broadcaster,recovery]).size!==3) throw new Error('Use distinct owner, broadcaster and recovery addresses');
    const args=[from,broadcaster,recovery,86400n];
    gas=BigInt(net.gas?.BasicFactory?.sendWithGasLimit??factory.gas.sendWithGasLimit);
    const {result}=await client.simulateContract({address:to,abi:factoryAbi,functionName:'cloneBlox',
      args,account:from,gas});
    data=encodeFunctionData({abi:factoryAbi,functionName:'cloneBlox',args});
    details={predictedAccount:result,broadcaster,recovery,timelockSeconds:86400};
  } else if (kind==='bloxchain-request'||kind==='bloxchain-approve') {
    to=getAddress(config.account);
    if (!await client.getCode({address:to})) throw new Error('Governed account is not deployed');
    const asking=kind==='bloxchain-request';
    const spend=asking?BigInt(config.amountWei):0n;
    if (asking&&(spend<=0n||spend>10n**16n)) throw new Error('Expected at most 0.01 test ETH');
    const target=asking?getAddress(config.recipient):null;
    const functionName=asking?'executeWithTimeLock':'approveTimeLockExecution';
    const args=asking?[target,spend,keccak256(toHex('__bloxchain_native_transfer__()')).slice(0,10),
      '0x',30000n,keccak256(toHex('NATIVE_TRANSFER'))]:[BigInt(config.txId)];
    const {result}=await client.simulateContract({account:from,address:to,abi:guardAbi,functionName,args});
    data=encodeFunctionData({abi:guardAbi,functionName,args});
    details=asking?{target,requestedWei:String(spend),simulatedRequestId:String(result)}:
      {requestId:String(args[0])};
  } else throw new Error('Unknown sponsor plan type');
  const [estimated,fees,nonce,balance]=await Promise.all([
    gas??client.estimateGas({account:from,to,data,value}),
    client.estimateFeesPerGas(),client.getTransactionCount({address:from,blockTag:'pending'}),
    client.getBalance({address:from})
  ]);
  gas??=estimated*120n/100n;
  const maxCost=value+gas*fees.maxFeePerGas;
  if (maxCost>balance) throw new Error('Sepolia balance does not cover the maximum cost');
  return {from,to,data,value:value.toString(),gas:gas.toString(),nonce,
    maxFeePerGas:fees.maxFeePerGas.toString(),maxPriorityFeePerGas:fees.maxPriorityFeePerGas.toString(),details};
}
module.exports={buildPlan};
