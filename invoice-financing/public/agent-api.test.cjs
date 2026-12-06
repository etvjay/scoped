const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {agentApi}=require('./agent-api.cjs');
const {quoteData,acceptanceData}=require('./signing.cjs');
const {agentHttpHandler}=require('./agent-http.cjs');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {join}=require('node:path');
const key=label=>privateKeyToAccount(v.keccak256(v.toHex(label)));
const agentA=key('integration agent A'),agentB=key('integration agent B'),lender=key('integration lender');
const settlement=v.getAddress(v.toHex(13,{size:20}));
const recipient=v.getAddress(v.toHex(14,{size:20}));
const hash=v.keccak256(v.toHex('original close submission'));

async function fixture(){
  const chainId=11155111, exporterName='exporter.financing.eth';
  const now=BigInt(Math.floor(Date.now()/1000));
  const signable={chainId,settlement,terms:{recipient,amountIn:100000000000000n,advance:1000000n,deadline:now+600n,nonce:1n}};
  const quote=quoteData(signable,now), quoteDigest=v.hashTypedData(quote), invoiceTag=9n;
  const split=s=>{const {r,s:second,v:recovery}=v.parseSignature(s);return {r,s:second,v:Number(recovery)};};
  const deal={id:'deal-1',chainId,exporterName,config:{settlement},terms:signable.terms,quoteDigest,
    lenderSignature:split(await lender.signTypedData(quote)),
    proof:{a:[1n,2n],b:[[3n,4n],[5n,6n]],c:[7n,8n],signals:[invoiceTag,1n,2n,3n,4n,5n,6n,7n,8n]},
    document:'private document'};
  let current=agentA, last;
  const reader={
    getChainId:async()=>chainId,
    readPointer:async()=>current===agentA?'a.agent.eth':'b.agent.eth',
    resolveSigner:async()=>current.address,readDelegate:async()=>current.address,
    readEndpoint:async()=> 'https://agent.example.org/mcp'
  };
  const run=agentApi({loadDeal:async id=>id===deal.id?deal:null,
    getHead:async()=>({number:500n,timestamp:now}),readersFor:()=>reader,
    submitClose:async request=>{last=request;return {hash,state:'submitted'};},
    readResult:async()=>({hash,state:'confirmed',payout:1000000n,unsafe:'do not forward'})
  });
  const disposition=acceptanceData({...signable,quoteDigest,invoiceTag});
  return {run,deal,current:()=>current,last:()=>last,rotate(){current=agentB;},
    async signature(account){return split(await account.signTypedData(disposition));}};
}

test('agent workflow previews a typed acceptance and stops the old signer after rotation',async()=>{
  const {run,rotate,signature,deal,last}=await fixture();
  const lookup={dealId:deal.id,exporterName:deal.exporterName};
  const identity=await run('resolve_deal',lookup);
  assert.equal(identity.signer,agentA.address);
  const original=await run('preview_close',{dealId:deal.id});
  assert.equal(original.acceptance.message.invoiceTag,9n);
  assert.equal((await run('get_quote_and_proof',{dealId:deal.id})).document,undefined);
  const stale=await signature(agentA);
  rotate();
  await assert.rejects(run('submit_acceptance',{dealId:deal.id,quoteDigest:deal.quoteDigest,signature:stale}),/authority_changed/);
  assert.equal(last(),undefined);
  const next=await run('preview_close',{dealId:deal.id});
  assert.deepEqual(next.acceptance,original.acceptance);
  assert.equal(next.signer,agentB.address);
  assert.deepEqual(await run('submit_acceptance',{dealId:deal.id,quoteDigest:deal.quoteDigest,signature:await signature(agentB)}),
    {hash,state:'submitted'});
  assert.equal(last().deal.id,deal.id);
  assert.deepEqual(await run('get_execution_result',{dealId:deal.id}),{hash,state:'confirmed',payout:1000000n});
});

test('two separately launched agents use the CLI across rotation on the same deal',async t=>{
  const {run,deal,rotate}=await fixture();
  const server=createServer(agentHttpHandler(run));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const command=join(__dirname,'agent-cli.cjs');
  const runProcess=promisify(execFile);
  const context={dealId:deal.id,exporterName:deal.exporterName};
  const env={...process.env,INVOICE_AGENT_API:'http://127.0.0.1:'+server.address().port};
  async function cli(method,args,agentKey){
    const {stdout}=await runProcess(process.execPath,[command,method,JSON.stringify(args)],{
      env:{...env,INVOICE_AGENT_KEY:agentKey??''},timeout:8000
    });
    return JSON.parse(stdout);
  }
  const onlyId={dealId:deal.id};
  const snapshot=await cli('get_quote_and_proof',onlyId);
  const first=await cli('resolve_deal',context);
  const oldPreview=await cli('preview_close',onlyId);
  const old=await cli('sign_acceptance',{preview:oldPreview,expectedQuote:snapshot.quoteDigest},
    v.keccak256(v.toHex('integration agent A')));
  assert.equal(first.signer,agentA.address);
  rotate();
  await assert.rejects(cli('submit_acceptance',old),/authority_changed/);
  const replacement=await cli('resolve_deal',context);
  assert.equal(replacement.signer,agentB.address);
  assert.deepEqual(await cli('get_quote_and_proof',onlyId),snapshot);
  const preview=await cli('preview_close',onlyId);
  const signed=await cli('sign_acceptance',{preview,expectedQuote:snapshot.quoteDigest},
    v.keccak256(v.toHex('integration agent B')));
  assert.deepEqual(await cli('submit_acceptance',signed),{hash,state:'submitted'});
  assert.deepEqual(await cli('get_execution_result',onlyId),{hash,state:'confirmed',payout:'1000000'});
});

test('transport rejects extra fields and namespace / quote substitution',async()=>{
  const {run,deal,signature}=await fixture();
  const id={dealId:deal.id};
  await assert.rejects(run('resolve_deal',{...id,exporterName:'other.financing.eth'}),/namespace/);
  await assert.rejects(run('get_quote_and_proof',{...id,witness:'never forward'}),/input/);
  await assert.rejects(run('submit_acceptance',{...id,quoteDigest:hash,signature:await signature(agentA)}),/quote/);
});
