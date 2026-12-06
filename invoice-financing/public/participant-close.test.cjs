const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {createParticipantServer}=require('./participant-server.cjs');

test('participant close views bind the stored exporter and separate authority from canonical payout',async t=>{
  const exporter='0x'+'11'.repeat(20),delegate='0x'+'22'.repeat(20),settlement='0x'+'33'.repeat(20);
  const hash='0x'+'44'.repeat(32),quoteDigest='0x'+'55'.repeat(32),dealId='sep-owner';
  const lenderSignature={r:hash,s:hash,v:27};
  const deal={id:dealId,chainId:11155111,pairingId:hash,exporterName:'owner.invoice-financing-sandbox.eth',
    config:{settlement},terms:{recipient:exporter,advance:1000000n,amountIn:100000000000000n,deadline:500n,nonce:21n},
    quoteDigest,lenderSignature,proof:{a:[1n,2n],b:[[3n,4n],[5n,6n]],c:[7n,8n],signals:Array(9).fill(9n)}};
  let signer=delegate, paid=false,consumed=false;
  const client={getChainId:async()=>11155111,getBlock:async()=>({number:42n,timestamp:200n}),
    async readContract(input){
      assert.equal(input.blockNumber,42n);assert.equal(input.address,settlement);
      assert.ok(['usedQuote','financed'].includes(input.functionName));return consumed;
    }};
  const onboarding={claim:async request=>({exporter:request.exporter,label:request.label})};
  const server=createParticipantServer({client,onboarding,issuer:{publicKey:{}},lookupPairing:async()=>({
    mode:'sandbox',pairingId:hash,exporter,config:deal.config}),
    deals:{get:id=>id===dealId?deal:null},closeViews:{
      readersFor:()=>({getChainId:client.getChainId,readPointer:async()=>'agent.eth',
        readDelegate:async()=>delegate,resolveSigner:async()=>signer,readEndpoint:async()=>'https://agent.example/mcp'}),
      verifiedFunding:async ({blockNumber})=>blockNumber===42n,
      readResult:async()=>({hash,internalId:5n,blockNumber:43n,state:paid?'confirmed':'denied',
        bloxStatus:paid?5:6,...(paid&&{payout:1000000n})})
    }});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const authorization={request:{exporter,label:'owner',nonce:hash,deadline:'400'},signature:'0x'+'aa'.repeat(65)};
  async function call(path,extra={}){
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/participant/'+path,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({authorization,dealId,...extra})});
    return [response.status,await response.json()];
  }
  const [status,{result:preview}]=await call('close-preview');
  assert.equal(status,200);assert.equal(preview.signer,delegate);assert.equal(preview.funding,'ready');
  assert.deepEqual(await call('funding'),[200,{result:{state:'sandbox_unavailable',mode:'sandbox',blockNumber:'42'}}]);
  assert.equal((await call('close-result',{hash}))[0],400);
  assert.equal((await call('close-result',{authorization:{...authorization,request:{...authorization.request,label:'other'}}}))[0],403);
  signer='0x'+'88'.repeat(20);
  assert.deepEqual(await call('close-preview'),[409,{error:'authority_changed'}]);
  const [,denied]=await call('close-result');
  assert.deepEqual(denied,{result:{state:'denied',hash,internalId:'5',bloxStatus:6,blockNumber:'43'}});
  paid=true;
  assert.deepEqual((await call('close-result'))[1],{result:{state:'confirmed',hash,internalId:'5',bloxStatus:5,blockNumber:'43',payout:'1000000'}});
  signer=delegate;consumed=true;
  assert.deepEqual(await call('close-preview'),[409,{error:'Deal already consumed'}]);
});
