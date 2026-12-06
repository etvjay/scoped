const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {packetToBytes}=require('viem/ens');
const {planDiscoveryRecords,previewAppointment}=require('./discovery-plan.cjs');
const signer=v.getAddress(v.toHex(10,{size:20})),resolver=v.getAddress(v.toHex(11,{size:20}));
const name='exporter.financing.eth',agent='agent.operator.eth';
const current={chainId:11155111,owner:signer,signer,resolver,name};
const abi=v.parseAbi(['function setText(bytes,string,string)','function setAddress(bytes,uint256,bytes)']);

test('only the verified name owner can publish a pointer or independent agent records',()=>{
  const [pointer]=planDiscoveryRecords({...current,type:'exporter',agentName:agent});
  assert.equal(pointer.to,resolver);
  assert.equal(pointer.from,signer);
  assert.deepEqual(v.decodeFunctionData({abi,data:pointer.data}).args,
    [v.toHex(packetToBytes(name)),'invoice-financing.agent',agent]);
  const records=planDiscoveryRecords({...current,name:agent,type:'agent',endpoint:'https://operator.example/mcp'});
  assert.deepEqual(v.decodeFunctionData({abi,data:records[0].data}).args,[v.toHex(packetToBytes(agent)),60n,signer.toLowerCase()]);
  assert.deepEqual(v.decodeFunctionData({abi,data:records[1].data}).args,
    [v.toHex(packetToBytes(agent)),'agent-endpoint[mcp]','https://operator.example/mcp']);
  assert.throws(()=>planDiscoveryRecords({...current,type:'agent',endpoint:'http://operator.example/mcp'}),/Unsafe/);
  assert.throws(()=>planDiscoveryRecords({...current,type:'exporter',agentName:agent,owner:v.toHex(12,{size:20})}),/owner/);
});

test('appointment resumes from empty delegate and will not publish a pointer for an unresolved agent',async()=>{
  const registry=v.getAddress(v.toHex(20,{size:20})),next=v.getAddress(v.toHex(21,{size:20}));
  const input={exporter:signer,exporterLabel:'fresh',agentName:agent};
  let current=signer,pointer='',resolved=next;
  const client={getChainId:async()=>11155111,getBlock:async()=>({number:45n,timestamp:100n}),
    getEnsAddress:async req=>{assert.equal(req.blockNumber,45n);return resolved;},
    getEnsText:async req=>{
      assert.equal(req.blockNumber,45n);
      return req.key==='agent-endpoint[mcp]'?'https://operator.example/mcp':pointer;
    },
    readContract:async req=>{
      assert.equal(req.blockNumber,45n);assert.equal(req.address,registry);
      if(req.functionName==='findOwner')return current;
      if(req.functionName==='findTokenId')return 7n;
      if(req.functionName==='roles')return 0n;
      throw Error('Unexpected ENS read');
    }};
  const options={readExporter:async()=>({state:'registered',exporterRegistry:registry,resolver,expiresAt:500n}),
    review:async step=>({...step,nonce:12})};
  assert.equal((await previewAppointment(client,input,options)).step.stage,'unregister_delegate');
  current=v.zeroAddress;
  assert.equal((await previewAppointment(client,input,options)).step.stage,'register_delegate');
  current=next;
  assert.equal((await previewAppointment(client,input,options)).step.stage,'set_agent_pointer');
  pointer=agent;
  assert.equal((await previewAppointment(client,input,options)).state,'appointed');
  resolved=null;
  await assert.rejects(previewAppointment(client,input,options),/resolve an agent signer/);
});
