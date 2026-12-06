const assert=require('node:assert/strict');
const v=require('viem');
const {createSepoliaReader}=require('./chain.cjs');
const {planExporterProxies}=require('./wallet-provision.cjs');
const {readGovernedPair,simulateGovernedMint}=require('./governed-provision.cjs');
const {previewMarketQuote}=require('./settlement-plan.cjs');
const mockAddress=i=>v.getAddress(v.toHex(i,{size:20}));
async function main(){
  const client=createSepoliaReader(process.env.SEPOLIA_RPC_URL);
  const simUrl=process.env.SEPOLIA_SIM_RPC_URL;
  if(simUrl&&new URL(simUrl).protocol!=='https:')throw Error('Expected HTTPS simulation RPC');
  const simulationClient=simUrl?createSepoliaReader(simUrl):client;
  const chainId=await client.getChainId();
  const {number:blockNumber}=await client.getBlock({blockTag:'safe'});
  const exporter='0x687428a6fC5dCfE76eE602373b4960035fe2D8e3';
  const steps=planExporterProxies({chainId,exporter,namespace:'financing-fixture.eth',exporterLabel:'unsigned-rehearsal'});
  const proxyAbi=v.parseAbi(['function deployProxy(address,uint256,bytes) returns(address)']);
  for(const step of steps){
    const {args}=v.decodeFunctionData({abi:proxyAbi,data:step.data});
    const {result}=await client.simulateContract({address:step.to,abi:proxyAbi,functionName:'deployProxy',
      args,account:step.from,blockNumber});
    assert.ok(v.isAddress(result)&&result!==v.zeroAddress);
  }
  const pair=await readGovernedPair(client,{chainId,exporter,lenderOwner:exporter,
    lenderAgent:mockAddress(101),broadcaster:mockAddress(102),recovery:mockAddress(103)},blockNumber);
  assert.equal(pair.state,'mint_required');
  await simulateGovernedMint(client,{step:pair.step,blockNumber,simulationClient});
  const quote=await previewMarketQuote(client,{blockNumber,amountIn:100000000000000n,advance:1000000n});
  console.log(JSON.stringify({utc:new Date().toISOString(),block:String(blockNumber),ensProxySimulations:steps.length,
    governedPrediction:'matched',governedState:pair.state,governedMintSimulation:'matched',testUsdcQuoteRaw:String(quote.estimatedOutput)}));
}
main().catch(error=>{console.error(error.shortMessage||error.message,error.cause?.data?.errorName??error.cause?.details??'');process.exitCode=1;});
