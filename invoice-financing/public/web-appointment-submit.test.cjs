const {test}=require('node:test');
const assert=require('node:assert/strict');
const {planDelegateRotation}=require('./provision.cjs');
const {planDiscoveryRecords}=require('./discovery-plan.cjs');

test('the exporter wallet sends only exact appointment steps, once per original hash',async()=>{
  const {createAppointmentSubmission}=await import('./web/submission.mjs');
  const exporter='0x'+'01'.repeat(20),registry='0x'+'02'.repeat(20),
    agent='0x'+'04'.repeat(20),resolver='0x'+'05'.repeat(20),hash='0x'+'be'.repeat(32);
  const [unregister,register]=planDelegateRotation({chainId:11155111,actor:exporter,exporter,
    registry,namespaceMatches:true,currentOwner:'0x'+'03'.repeat(20),tokenId:7n,next:agent,nonce:0,
    now:1765000000,expiresAt:1770000000});
  const [pointer]=planDiscoveryRecords({chainId:11155111,owner:exporter,signer:exporter,
    resolver,name:'fixture.invoice-financing-sandbox.eth',type:'exporter',
    agentName:'independent-agent.eth'});
  const review=(step,nonce)=>({...step,value:'0',nonce,gas:'250000',maxFeePerGas:'2000000000',
    maxPriorityFeePerGas:'1000000',maxCost:String(250000n*2000000000n)});
  const rows=new Map(),sent=[];
  const storage={getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  let count=3;
  const wallet={request:async({method,params})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_accounts')return [exporter];
    if(method==='eth_getTransactionCount')return '0x'+count.toString(16);
    assert.equal(method,'eth_sendTransaction');
    sent.push(params[0]);count=Number(params[0].nonce)+1;return hash;
  }};
  const flow=createAppointmentSubmission({wallet,storage,locks:{request:(_k,fn)=>fn()}});
  await assert.rejects(flow.send({account:exporter,agentName:'independent-agent.eth',to:registry},
    review({...register,to:resolver},3)),/reviewed appointment/i);
  await assert.rejects(flow.send({account:exporter,agentName:'independent-agent.eth',to:resolver},
    review({...pointer,stage:'register_delegate'},3)),/reviewed appointment/i);
  await assert.rejects(flow.send({account:exporter,agentName:'other.eth',to:resolver},
    review({...pointer},3)),/reviewed appointment/i);
  assert.equal(await flow.send({account:exporter,agentName:'independent-agent.eth',to:resolver},
    review(pointer,3)),hash);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,resolver);
  assert.equal(sent[0].value,'0x0');
  const resumed=createAppointmentSubmission({wallet,storage,locks:{request:(_k,fn)=>fn()}});
  assert.equal(resumed.pending({account:exporter,agentName:'independent-agent.eth',to:resolver}).hash,hash);
  await assert.rejects(resumed.send({account:exporter,agentName:'independent-agent.eth',to:resolver},
    review(pointer,3)),/original transaction/i);
  resumed.confirm({account:exporter,agentName:'independent-agent.eth',stage:'set_agent_pointer'},hash);
  assert.equal(resumed.pending({account:exporter,agentName:'independent-agent.eth'}),null);
  // A delegate rotation starts with the exact unregister of the current token.
  const rotation=createAppointmentSubmission({wallet,storage,locks:{request:(_k,fn)=>fn()}});
  assert.equal(await rotation.send({account:exporter,agentName:'independent-agent.eth',to:registry},
    review(unregister,4)),hash);
  assert.equal(sent[1].data,unregister.data);
  rotation.confirm({account:exporter,agentName:'independent-agent.eth',stage:'unregister_delegate'},hash);
  assert.equal(await rotation.send({account:exporter,agentName:'independent-agent.eth',to:registry},
    review(register,5)),hash);
  assert.equal(sent[2].data,register.data);
});
