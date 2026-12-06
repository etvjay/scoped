const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const v=require('viem');
const {createSepoliaReader}=require('./chain.cjs');
const {reviewWalletStep}=require('./wallet-provision.cjs');

const name='invoice-financing-sandbox.eth';
const owner='0x687428a6fC5dCfE76eE602373b4960035fe2D8e3';
const factory='0xDa70306C98E97eCe36F997a21368e53298572991';
const implementation='0x0822d199699f0a9D378617817a1439663234a126';
const resolverImplementation='0x115eb53F0c60696633855F90b138178Fb40b2b2C';
const abi=v.parseAbi(['function deployProxy(address,uint256,bytes) returns(address)']);
const stringify=x=>JSON.stringify(x,(_,value)=>typeof value==='bigint'?String(value):value,2);

async function main(){
  const rpc=process.env.SEPOLIA_RPC_URL;
  if(!rpc||new URL(rpc).protocol!=='https:')throw Error('Set an HTTPS Sepolia RPC URL');
  const c=createSepoliaReader(rpc);
  assert.equal(await c.getChainId(),11155111);
  const cli=(...args)=>JSON.parse(execFileSync(join(__dirname,'../../node_modules/.bin/ens'),
    [...args,'--chain','sepolia','--format','json'],{
      env:{...process.env,ETH_RPC_URL:rpc},encoding:'utf8',timeout:30000
    }));
  const registry=cli('subregistry','deploy',name,'--deployer',owner,'--root-account',owner,'--implementation',implementation);
  const resolver=cli('resolver','deploy',owner,'--admin',owner,'--salt','78390126','--name',name,
    '--records',JSON.stringify([{type:'address',address:owner,coinType:60}]));
  assert.equal(registry.alreadySet,false);
  const operations=[
    ['deploy_root_registry',registry,registry.subregistry,implementation],
    ['deploy_root_resolver',resolver,resolver.resolver,resolverImplementation]
  ];
  const head=await c.getBlock();
  const nonce=await c.getTransactionCount({address:owner,blockNumber:head.number});
  assert.equal(await c.getTransactionCount({address:owner,blockTag:'pending'}),nonce);
  const limits={maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:2000000000000000n};
  const steps=[];
  for(const [stage,plan,expected,impl] of operations){
    assert.equal(plan.alreadyDeployed,false);
    assert.ok(v.isAddressEqual(plan.to,factory));
    assert.equal(plan.value,'0');
    const {args}=v.decodeFunctionData({abi,data:plan.data});
    assert.ok(v.isAddressEqual(args[0],impl));
    const {result}=await c.simulateContract({address:factory,abi,functionName:'deployProxy',args,
      account:owner,blockNumber:head.number});
    assert.ok(v.isAddressEqual(result,expected));
    const reviewed=await reviewWalletStep(c,{step:{stage,chainId:11155111,from:owner,to:factory,
      value:0n,data:plan.data,nonce},signer:owner,limits});
    steps.push({...reviewed,nonce:nonce+steps.length,expected,implementation:impl,calldataHash:v.keccak256(plan.data)});
  }
  const maxTotal=steps.reduce((sum,step)=>sum+step.maxCost,0n);
  assert.ok(await c.getBalance({address:owner,blockNumber:head.number})>=maxTotal);
  const body=stringify({chainId:11155111,namespace:name,owner,blockNumber:head.number,blockHash:head.hash,maxTotal,steps});
  console.log(body);
  console.error('SHA-256 of manifest body: '+createHash('sha256').update(body).digest('hex'));
}

main().catch(error=>{console.error(error.shortMessage||error.message);process.exitCode=1;});
