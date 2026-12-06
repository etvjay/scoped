const v=require('viem');
const catalog=require('@bloxchain/contracts/official-deployed-addresses.json');
const factoryAbi=require('@bloxchain/contracts/abi/BasicFactory.abi.json');
const accountAbi=require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const TIMELOCK=86400n;

async function planGovernedMint({chainId,exporter,lenderOwner,lenderAgent,broadcaster,recovery}){
  if(chainId!==11155111)throw Error('Expected Sepolia');
  const [tenant,owner,agent,sender,backup]=[exporter,lenderOwner,lenderAgent,broadcaster,recovery].map(address=>v.getAddress(address));
  if([tenant,owner,agent,sender,backup].includes(v.zeroAddress)||
    new Set([owner,agent,sender,backup]).size!==4)throw Error('Expected distinct lender roles');
  const {BasicFactory,resolveOfficialNetwork,getOfficialBasicMint,basicFactorySendGasLimit}=await import('@bloxchain/sdk');
  const network=resolveOfficialNetwork(catalog,chainId), {factory,implementation}=getOfficialBasicMint(network);
  const pairingId=v.keccak256(v.encodeAbiParameters(v.parseAbiParameters('string,uint256,address,address'),
    ['invoice-financing-pair-v1',BigInt(chainId),tenant,owner]));
  const governed=BasicFactory.computeCloneAddress(factory,implementation,
    {deployer:owner,initialOwner:owner,index:0n,salt:pairingId});
  const data=v.encodeFunctionData({abi:factoryAbi,functionName:'cloneBloxDeterministic',
    args:[owner,sender,backup,TIMELOCK,0n,pairingId]});
  return {stage:'mint_governed',chainId,from:owner,to:factory,data,value:0n,
    gasFloor:basicFactorySendGasLimit(network),expected:{implementation,governed,pairingId,owner,
      exporter:tenant,lenderAgent:agent,broadcaster:sender,recovery:backup,timeLockPeriodSec:TIMELOCK}};
}

// This verifies mint identity and account roles, not the later close policy.
async function readGovernedPair(client,input,blockNumber){
  if(typeof blockNumber!=='bigint'||blockNumber<0n||await client.getChainId()!==11155111){
    throw Error('Expected a pinned Sepolia block');
  }
  const step=await planGovernedMint(input);
  const {implementation,governed,pairingId,owner,broadcaster,recovery,timeLockPeriodSec}=step.expected;
  const factory=(functionName,args=[])=>client.readContract({address:step.to,abi:factoryAbi,functionName,args,blockNumber});
  const [predicted,source,registered,code]=await Promise.all([
    factory('predictClone',[owner,owner,0n,pairingId]),factory('implementation'),
    factory('isClone',[governed]),client.getCode({address:governed,blockNumber})
  ]);
  const deployed=!!code&&code!=='0x';
  if(!v.isAddressEqual(predicted,governed)||!v.isAddressEqual(source,implementation)||registered!==deployed){
    throw Error('Governed account provenance mismatch');
  }
  if(!deployed)return {state:'mint_required',step};
  const read=functionName=>client.readContract({address:governed,abi:accountAbi,functionName,
    account:owner,blockNumber});
  const [liveOwner,relays,backup,delay]=await Promise.all(
    ['owner','getBroadcasters','getRecovery','getTimeLockPeriodSec'].map(read));
  if(!v.isAddressEqual(liveOwner,owner)||relays.length!==1||!v.isAddressEqual(relays[0],broadcaster)||
    !v.isAddressEqual(backup,recovery)||delay!==timeLockPeriodSec)throw Error('Governed account roles changed');
  return {state:'minted',governed,pairingId,step:null};
}

module.exports={planGovernedMint,readGovernedPair};
