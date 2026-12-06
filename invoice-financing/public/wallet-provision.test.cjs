const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {planExporterProxies,reviewWalletStep}=require('./wallet-provision.cjs');

const exporter='0x0000000000000000000000000000000000000001';
const other='0x0000000000000000000000000000000000000002';
const factory='0xDa70306C98E97eCe36F997a21368e53298572991';
const input={chainId:11155111,exporter,namespace:'financing.eth',exporterLabel:'exporter-one'};
const factories=v.parseAbi(['function deployProxy(address,uint256,bytes)']);

test('only the exporter receives initial rights on deterministic separate ENS proxies',()=>{
  const [registry,resolver]=planExporterProxies(input);
  const decode=x=>v.decodeFunctionData({abi:factories,data:x.data}).args;
  const [registryImpl,registrySalt,registryInit]=decode(registry);
  const [resolverImpl,resolverSalt,resolverInit]=decode(resolver);
  assert.equal(registry.from,exporter);
  assert.equal(resolver.from,exporter);
  assert.equal(registry.to,factory);
  assert.equal(resolver.to,factory);
  assert.equal(registryImpl,'0x0822d199699f0a9D378617817a1439663234a126');
  assert.equal(resolverImpl,'0x115eb53F0c60696633855F90b138178Fb40b2b2C');
  assert.notEqual(registrySalt,resolverSalt);
  const admin='struct Grant { address account; uint256 roles; }';
  const abi=v.parseAbi([admin,'function initialize(Grant[])']);
  assert.deepEqual(v.decodeFunctionData({abi,data:registryInit}).args,[[{account:exporter,roles:4097n}]]);
  const records=v.parseAbi([admin,'function initialize(Grant[],bytes[])']);
  const [grants,init]=v.decodeFunctionData({abi:records,data:resolverInit}).args;
  assert.deepEqual(grants.map(g=>g.account),[exporter]);
  const addressCall=v.decodeFunctionData({abi:v.parseAbi(['function setAddress(bytes,uint256,bytes)']),data:init[0]});
  assert.equal(addressCall.args[1],60n);
  assert.equal(addressCall.args[2],exporter);
  assert.notEqual(decode(planExporterProxies({...input,exporterLabel:'exporter-two'})[0])[1],registrySalt);
  assert.throws(()=>planExporterProxies({...input,namespace:'exporter.financing.eth'}),/namespace/);
});

test('preview calculates worst-case gas cost, enforces signer and stops on pending nonce',async()=>{
  const [step]=planExporterProxies(input);
  const client={
    getChainId:async()=>11155111, getTransactionCount:async()=>4,
    estimateGas:async request=>{
      assert.deepEqual(request,{account:exporter,to:factory,data:step.data,value:0n});
      return 100000n;
    },
    getBlock:async()=>({baseFeePerGas:20n})
  };
  const limits={maxFeePerGas:50n,maxPriorityFeePerGas:5n,maxCost:6000000n};
  const preview=await reviewWalletStep(client,{step,signer:exporter,limits});
  assert.equal(preview.nonce,4);
  assert.equal(preview.gas,120000n);
  assert.equal(preview.maxCost,6000000n);
  await assert.rejects(reviewWalletStep(client,{step,signer:other,limits}),/signer/);
  await assert.rejects(reviewWalletStep(client,{step,signer:exporter,limits:{...limits,maxCost:5999999n}}),/cost/);
  client.getTransactionCount=async ({blockTag})=>blockTag==='latest'?4:5;
  await assert.rejects(reviewWalletStep(client,{step,signer:exporter,limits}),/pending/);
});

test('wallet preview simulates the exact SDK mint gas envelope before returning it',async()=>{
  const [original]=planExporterProxies(input);
  const step={...original,gasFloor:200000n};
  let simulated;
  const client={getChainId:async()=>11155111,getTransactionCount:async()=>4,
    getBlock:async()=>({baseFeePerGas:20n}),
    call:async request=>{simulated=request;},estimateGas:async()=>100000n};
  const preview=await reviewWalletStep(client,{step,signer:exporter,
    limits:{maxFeePerGas:50n,maxPriorityFeePerGas:5n,maxCost:10000000n}});
  assert.equal(preview.maxCost,10000000n);
  assert.equal(preview.gas,200000n);
  // Plain call: fee-bearing simulations reject fresh or lightly funded signers
  // on several providers even when the mined send is fine.
  assert.deepEqual(simulated,{account:exporter,to:factory,data:step.data,value:0n});
});

test('mint wallet review uses the pinned simulator instead of the default unbounded call',async()=>{
  const [original]=planExporterProxies(input);
  const step={...original,stage:'mint_governed',gasFloor:100000000n};
  const client={getChainId:async()=>11155111,getTransactionCount:async()=>0,
    getBlock:async()=>({baseFeePerGas:100n}),call:async()=>{throw Error('Wrong simulation provider');}};
  let verified=false;
  const preview=await reviewWalletStep(client,{step,signer:exporter,
    limits:{maxFeePerGas:20000000n,maxPriorityFeePerGas:1000000n,maxCost:2000000000000000n},
    simulate:async candidate=>{assert.equal(candidate,step);verified=true;}});
  assert.equal(verified,true);
  assert.equal(preview.gas,100000000n);
  assert.equal(preview.maxCost,2000000000000000n);
});
