const test=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {planNamespaceRegistrar,planExporterNamespace,readExporterReceipt}=require('./namespace.cjs');

const owner='0x687428a6fC5dCfE76eE602373b4960035fe2D8e3';
const registry='0x31Afe028210b32cc40E3cd77E252bd345d0b1864';
const resolver='0x2Ad7eD7AfA3162b93C0c4A0110ae56a2d1a6f6A4';
const registrar='0x00000000000000000000000000000000000000A1';
const eth='0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4';
const blockNumber=12281853n;
const block={number:blockNumber,timestamp:1796554488n,hash:'0x'+'11'.repeat(32)};
const exporter=v.getAddress('0x00000000000000000000000000000000000000B1');
const input={registrar,exporter,exporterLabel:'fresh-exporter',expiresAt:1796558088};
function reader({roles=0n,rootOwner=owner,forward=owner,expiry=1828090488n,chainId=11155111}={}){
  return {
    getChainId:async()=>chainId,getBlock:async()=>block,
    async readContract(req){
      assert.equal(req.blockNumber,blockNumber);
      if(req.functionName==='roles'){
        assert.equal(req.address,registry);
        assert.deepEqual(req.args,[0n,registrar]);
        return roles;
      }
      assert.equal(req.address,eth);
      assert.deepEqual(req.args,['invoice-financing-sandbox']);
      return {findOwner:rootOwner,getSubregistry:registry,getResolver:resolver,findExpiry:expiry}[req.functionName];
    },
    async getEnsAddress(req){
      assert.equal(req.name,'invoice-financing-sandbox.eth');
      assert.equal(req.blockNumber,blockNumber);
      assert.equal(req.coinType,60n);
      return forward;
    }
  };
}

test('live namespace bootstrap previews exactly the registrar role and no ETH transfer',async()=>{
  const {step}=await planNamespaceRegistrar(reader(),{registrar});
  assert.equal(step.from,owner);
  assert.equal(step.to,registry);
  assert.equal(step.chainId,11155111);
  assert.equal(step.value,0n);
  const {functionName,args}=v.decodeFunctionData({
    abi:v.parseAbi(['function grantRootRoles(uint256,address) returns(bool)']),data:step.data});
  assert.equal(functionName,'grantRootRoles');
  assert.deepEqual(args,[1n,registrar]);
});

test('bootstrap reuses an exact existing role but refuses broader privileges',async()=>{
  assert.equal((await planNamespaceRegistrar(reader({roles:1n}),{registrar})).step,null);
  await assert.rejects(planNamespaceRegistrar(reader({roles:4097n}),{registrar}),/unsafe/i);
});

test('bootstrap refuses the owner as registrar and rejects lost, expired or nonresolving root',async()=>{
  await assert.rejects(planNamespaceRegistrar(reader(),{registrar:owner}),/separate/i);
  for(const state of [{rootOwner:registrar},{forward:registrar},{expiry:block.timestamp},{chainId:1}]){
    await assert.rejects(planNamespaceRegistrar(reader(state),{registrar}),/Sepolia|namespace/i);
  }
});

test('no exporter writes are offered until a separate registrar has the exact role',async()=>{
  const input={registrar,exporter:'0x00000000000000000000000000000000000000B1',exporterLabel:'fresh-exporter'};
  const plan=await planExporterNamespace(reader(),input);
  assert.equal(plan.state,'registrar_unavailable');
  assert.equal(plan.step,null);
});

test('an authorized registrar cannot offer proxy setup for an occupied exporter label',async()=>{
  const client=reader({roles:1n});
  const read=client.readContract.bind(client);
  client.readContract=async req=>{
    if(req.address===registry&&req.functionName!=='roles'){
      assert.deepEqual(req.args,['fresh-exporter']);
      assert.equal(req.blockNumber,blockNumber);
      return req.functionName==='findOwner'?owner:v.zeroAddress;
    }
    return read(req);
  };
  await assert.rejects(planExporterNamespace(client,{registrar,
    exporter:'0x00000000000000000000000000000000000000B1',exporterLabel:'fresh-exporter'}),/occupied/i);
});

function exporterReader({minedRegistry=false,minedResolver=false,registered=false,badProxy=false}={}){
  const client=reader({roles:1n});
  const read=client.readContract.bind(client);
  const addresses=['0x0526885007B50f95B128A7e106189a4d1172e538','0x7067a5F92d804d1f7d88503E73fA4dd72fD67f94'];
  const predictions=new Map();
  client.readContract=async req=>{
    if(req.functionName==='predictProxyAddress'){
      assert.equal(req.args[0],exporter);
      assert.equal(req.blockNumber,blockNumber);
      if(!predictions.has(req.args[1]))predictions.set(req.args[1],addresses[predictions.size]);
      return predictions.get(req.args[1]);
    }
    if(req.functionName==='roles'&&req.args[0]!==0n)return 0n;
    if(req.functionName==='roles'&&req.address!==registry){
      return req.args[1]===exporter?4097n:0n;
    }
    if(req.address===registry&&req.functionName!=='roles'){
      assert.deepEqual(req.args,['fresh-exporter']);
      assert.equal(req.blockNumber,blockNumber);
      if(registered)return {findOwner:exporter,getSubregistry:addresses[0],
        getResolver:addresses[1],findExpiry:BigInt(input.expiresAt)}[req.functionName];
      return v.zeroAddress;
    }
    return read(req);
  };
  const ensAddress=client.getEnsAddress.bind(client);
  client.getEnsAddress=req=>req.name.startsWith('fresh-exporter.')?exporter:ensAddress(req);
  client.getCode=async ({address,blockNumber:at})=>{
    assert.equal(at,blockNumber);
    return (minedRegistry&&address===addresses[0])||(minedResolver&&address===addresses[1])?'0x6000':'0x';
  };
  client.getStorageAt=async ({address})=>v.padHex(badProxy?v.zeroAddress:
    address===addresses[0]?'0x0822d199699f0a9D378617817a1439663234a126':
      '0x115eb53F0c60696633855F90b138178Fb40b2b2C',{size:32});
  client.getTransactionCount=async()=>7;
  return {client,addresses};
}

test('a free exporter label gets two exporter-owned proxy preparations, not registrar wallet writes',async()=>{
  const {client}=exporterReader();
  const plan=await planExporterNamespace(client,input);
  assert.equal(plan.state,'proxy_setup');
  assert.deepEqual(plan.steps.map(s=>[s.stage,s.from,s.expected.name]),[
    ['deploy_exporter_registry',exporter,'fresh-exporter.invoice-financing-sandbox.eth'],
    ['deploy_exporter_resolver',exporter,'fresh-exporter.invoice-financing-sandbox.eth']
  ]);
});

test('onboarding resumes after a deployment, then registers once and verifies forward resolution',async()=>{
  const fixture=exporterReader();
  const first=await planExporterNamespace(fixture.client,input);
  const addresses=first.steps.map(s=>s.expected.address);
  assert.deepEqual(addresses,fixture.addresses);
  const pending=exporterReader({minedRegistry:true});
  const resumed=await planExporterNamespace(pending.client,input);
  assert.deepEqual(resumed.steps.map(s=>s.expected.address),[addresses[1]]);
  const deployed=exporterReader({minedRegistry:true,minedResolver:true});
  const register=await planExporterNamespace(deployed.client,input);
  assert.equal(register.state,'registration');
  assert.equal(register.steps[0].from,registrar);
  assert.equal(register.steps[0].nonce,7);
  assert.deepEqual(register.steps[0].expected,{owner:exporter,registry:addresses[0],resolver:addresses[1]});
  const done=exporterReader({minedRegistry:true,minedResolver:true,registered:true});
  assert.equal((await planExporterNamespace(done.client,input)).state,'registered');
  const bad=exporterReader({minedRegistry:true,badProxy:true});
  await assert.rejects(planExporterNamespace(bad.client,input),/implementation/i);
});

test('a successful exporter receipt does not advance without the exact registered effect',async()=>{
  const planned=exporterReader({minedRegistry:true,minedResolver:true}).client;
  const [step]=(await planExporterNamespace(planned,input)).steps;
  const hash='0x'+'22'.repeat(32);
  const client=exporterReader({minedRegistry:true,minedResolver:true,registered:true}).client;
  client.getTransaction=async()=>({hash,input:step.data.toUpperCase().replace(/^0X/,'0x'),from:step.from,to:step.to,
    value:0n,nonce:step.nonce,blockHash:block.hash});
  client.getTransactionReceipt=async()=>({transactionHash:hash,status:'success',from:step.from,to:step.to,
    blockNumber,blockHash:block.hash});
  client.getBlockNumber=async()=>blockNumber+1n;
  assert.equal((await readExporterReceipt(client,{step,hash,input})).status,'success');
  const resolve=client.getEnsAddress;
  client.getEnsAddress=req=>req.name===`fresh-exporter.invoice-financing-sandbox.eth`?owner:resolve(req);
  assert.equal((await readExporterReceipt(client,{step,hash,input})).status,'blocked');
  client.getTransactionReceipt=async()=>{throw Error('unavailable');};
  assert.equal((await readExporterReceipt(client,{step,hash,input})).status,'unknown');
});
