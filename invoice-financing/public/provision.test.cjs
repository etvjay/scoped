const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {planExporterRegistration,planDelegateRotation,reconcileProvision,readProvisionReceipt,APP_REGISTRY,ETH_REGISTRY}=require('./provision.cjs');
const address=n=>v.getAddress(v.toHex(n,{size:20}));
const exporter=address(20), service=address(21), child=address(22), resolver=address(23), next=address(24);
const head={chainId:11155111,rootOwner:address(25),appRegistry:APP_REGISTRY,nonce:12,expiresAt:2000,now:1000};
const register={...head,exporter,registrar:service,exporterLabel:'tenant-1',exporterRegistry:child,resolver,
  expectedRootOwner:head.rootOwner,expectedAppRegistry:APP_REGISTRY,rootExpiresAt:3000,registrarRoles:1n,
  exporterRegistryRoles:4097n,registrarChildRoles:0n,existingOwner:v.zeroAddress,existingRegistry:v.zeroAddress};

test('registers owner with resolver and subregistry but gives the registrar no child rights',()=>{
  const [step]=planExporterRegistration(register);
  assert.equal(step.from,service);assert.equal(step.to,APP_REGISTRY);
  assert.equal(step.nonce,12);assert.equal(step.value,0n);
  assert.deepEqual(v.decodeFunctionData({abi:v.parseAbi(['function register(string,address,address,address,uint256,uint64)']),data:step.data}).args,
    ['tenant-1',exporter,child,resolver,0n,2000n]);
  assert.throws(()=>planExporterRegistration({...register,chainId:1}),/Sepolia/);
  assert.throws(()=>planExporterRegistration({...register,registrarRoles:4097n}),/registrar/);
  assert.throws(()=>planExporterRegistration({...register,registrarChildRoles:1n}),/registrar/);
  assert.throws(()=>planExporterRegistration({...register,appRegistry:ETH_REGISTRY}),/binding/);
  assert.throws(()=>planExporterRegistration({...register,existingOwner:address(30)}),/occupied/);
  assert.deepEqual(planExporterRegistration({...register,existingOwner:exporter,existingRegistry:child}),[]);
});

test('delegate rotation can resume from an empty child with only the registration left',()=>{
  const args={...head,exporter,actor:exporter,registry:child,currentOwner:address(28),tokenId:5n,next,namespaceMatches:true};
  assert.deepEqual(planDelegateRotation(args).map(s=>[s.stage,s.nonce]),[['unregister_delegate',12],['register_delegate',13]]);
  assert.deepEqual(planDelegateRotation({...args,currentOwner:v.zeroAddress,nonce:13}).map(s=>[s.stage,s.nonce]),[['register_delegate',13]]);
  assert.deepEqual(planDelegateRotation({...args,currentOwner:next}),[]);
  assert.throws(()=>planDelegateRotation({...args,actor:service}),/exporter/);
});

test('unknown submission blocks continuation and mined mismatches never count as success',()=>{
  const steps=planDelegateRotation({...head,exporter,actor:exporter,registry:child,currentOwner:address(28),tokenId:5n,next,namespaceMatches:true});
  const hash=v.toHex(1,{size:32});
  const receipt={hash,stage:steps[0].stage,from:steps[0].from,to:steps[0].to,data:steps[0].data,nonce:12,value:0n};
  assert.equal(reconcileProvision({steps,receipts:[]}).next,steps[0]);
  assert.equal(reconcileProvision({steps,receipts:[{...receipt,status:'unknown'}]}).state,'unverified');
  assert.equal(reconcileProvision({steps,receipts:[{...receipt,status:'success',effectVerified:false}]}).state,'blocked');
  assert.equal(reconcileProvision({steps,receipts:[{...receipt,status:'success',effectVerified:true}]}).next,steps[1]);
  assert.equal(reconcileProvision({steps,receipts:[{...receipt,status:'success',effectVerified:true,nonce:13}]}).state,'blocked');
});

test('provisioning reads the original confirmed transaction and verifies its direct state effect',async()=>{
  const [step]=planExporterRegistration(register);
  const hash=v.toHex(99,{size:32}),blockHash=v.toHex(100,{size:32});
  const tx={hash,from:step.from,to:step.to,input:step.data,value:step.value,nonce:step.nonce,blockHash};
  const receipt={transactionHash:hash,status:'success',blockNumber:40n,blockHash,from:step.from,to:step.to};
  const client={getChainId:async()=>11155111,getTransaction:async()=>tx,getTransactionReceipt:async()=>receipt,
    getBlockNumber:async()=>41n,getBlock:async()=>({hash:blockHash})};
  const confirmed=await readProvisionReceipt(client,{step,hash,verifyEffect:async ({blockNumber})=>blockNumber===40n});
  assert.equal(reconcileProvision({steps:[step],receipts:[confirmed]}).state,'complete');
  client.getTransaction=async()=>({...tx,nonce:step.nonce+1});
  assert.equal((await readProvisionReceipt(client,{step,hash,verifyEffect:async()=>true})).status,'blocked');
  client.getTransactionReceipt=async()=>{throw Error('RPC timeout');};
  assert.equal((await readProvisionReceipt(client,{step,hash,verifyEffect:async()=>true})).status,'unknown');
});
