const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {once}=require('node:events');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {readFileSync,writeFileSync,statSync}=require('node:fs');
const {generatePrivateKey,privateKeyToAccount}=require('viem/accounts');
const {openOnboardingStore,onboardingData}=require('./onboarding.cjs');
const {createDemoIssuer}=require('./credential.cjs');
const {createParticipantServer}=require('./participant-server.cjs');
const {openDealStore}=require('./deal-store.cjs');
const {createAgentServer}=require('./agent-server.cjs');
const {parseSignature}=require('viem');
const {groth16}=require('snarkjs');
const run=promisify(execFile);

test('participant HTTP issues a private synthetic credential only to the pairing exporter',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-participant-'));
  const store=openOnboardingStore(join(dir,'onboarding.sqlite'));
  const issuer=await createDemoIssuer(Buffer.alloc(32,24));
  const owner=privateKeyToAccount(generatePrivateKey());
  const another=privateKeyToAccount(generatePrivateKey());
  const pairId='0x'+'53'.repeat(32);
  const pair={mode:'byo',exporter:owner.address,config:{business:901n,
    asset:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',...issuer.publicKey}};
  const server=createParticipantServer({onboarding:store,issuer,
    client:{getChainId:async()=>11155111,getBlock:async()=>({number:44n,timestamp:200n})},
    lookupPairing:async(id,block)=>id===pairId&&block===44n?pair:null});
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    store.close();
    rmSync(dir,{recursive:true});
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const call=async body=>fetch(origin+'/participant/issue',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  async function signed(wallet,label){
    const request={exporter:wallet.address,label,nonce:'0x'+'13'.repeat(32),
      deadline:BigInt(Math.floor(Date.now()/1000))+300n};
    return {request:{...request,deadline:String(request.deadline)},signature:await wallet.signTypedData(onboardingData(request))};
  }
  const authorization=await signed(owner,'fresh');
  const response=await call({authorization,pairingId:pairId,face:'1250000'});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const {result}=await response.json();
  assert.equal(result.credential.business,'901');
  assert.equal(result.credential.face,'1250000');
  assert.match(result.credential.s,/^[0-9]+$/);
  assert.equal((await call({authorization:await signed(another,'another'),pairingId:pairId,face:'1250000'})).status,403);
  assert.equal((await call({authorization:{...authorization,request:{...authorization.request,exporter:another.address}},
    pairingId:pairId,face:'1250000'})).status,403);
  assert.equal((await call({authorization,pairingId:pairId,face:'1250000',privateWitness:{face:'secret'}})).status,400);
  const appointment=await fetch(origin+'/participant/appointment',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({authorization,agentName:'outside.operator.eth',exporter:another.address})});
  assert.equal(appointment.status,400);
});

test('participant HTTP and local CLI attach a fresh proof that is safe to retrieve through the agent HTTP API',async t=>{
  const proofDir=process.env.INVOICE_PROOF_DIR;
  assert.ok(proofDir,'Set INVOICE_PROOF_DIR to the matching proof artifacts');
  const vk=JSON.parse(readFileSync(join(proofDir,'verification.json'),'utf8'));
  const dir=mkdtempSync(join(tmpdir(),'invoice-participant-'));
  const onboarding=openOnboardingStore(join(dir,'onboarding.sqlite'));
  const deals=openDealStore(join(dir,'deals.sqlite'));
  const servers=[];
  t.after(async()=>{
    await Promise.all(servers.map(server=>new Promise(resolve=>server.close(resolve))));
    onboarding.close();deals.close();
    await globalThis.curve_bn128?.terminate();
    rmSync(dir,{recursive:true});
  });
  async function start(server){
    servers.push(server);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    return async (path,body)=>fetch(origin+path,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  }
  const issuer=await createDemoIssuer(Buffer.alloc(32,24));
  const exporter=privateKeyToAccount(generatePrivateKey()),lender=privateKeyToAccount(generatePrivateKey());
  const recipient=exporter.address, pairingId='0x'+'63'.repeat(32),dealId='fresh-credential-proof';
  const address=n=>'0x'+String(n).padStart(40,'0');
  const config={settlement:address(11),verifier:address(12),governed:address(13),lenderAgent:address(14),
    broadcaster:address(15),lenderOwner:lender.address,business:901n,
    asset:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',...issuer.publicKey};
  const terms={recipient,advance:'1000000',amountIn:'100000000000000',deadline:'2000',nonce:'21'};
  const client={getChainId:async()=>11155111,getBlock:async()=>({number:44n,timestamp:1000n}),
    simulateContract:async req=>{
      assert.equal(req.functionName,'quoteExactInputSingle');assert.equal(req.blockNumber,44n);
      return {result:[4600000n,1n,0,90000n]};
    },
    readContract:async req=>{
      assert.equal(req.address,config.verifier);assert.equal(req.blockNumber,44n);
      const [a,b,c,signals]=req.args;
      return groth16.verify(vk,signals.map(String),{protocol:'groth16',curve:'bn128',
        pi_a:[...a.map(String),'1'],pi_b:[...b.map(([x,y])=>[String(y),String(x)]),['1','0']],
        pi_c:[...c.map(String),'1']});
    }};
  const lookupPairing=async (id,block)=>id===pairingId&&block===44n?{
    mode:'byo',exporter:recipient,exporterName:'fresh.invoice-financing-sandbox.eth',pairingId,config}:null;
  const call=await start(createParticipantServer({client,onboarding,issuer,deals,lookupPairing}));
  const request={exporter:recipient,label:'fresh',nonce:'0x'+'73'.repeat(32),
    deadline:BigInt(Math.floor(Date.now()/1000))+300n};
  const authorization={request:{...request,deadline:String(request.deadline)},
    signature:await exporter.signTypedData(onboardingData(request))};
  const base={pairingId,authorization};
  async function participant(path,body){
    const response=await call('/participant/'+path,{...base,...body});
    assert.equal(response.status,200);
    return response.json();
  }
  const issued=await participant('issue',{face:'1250000'});
  const {credential}=issued.result;
  const quote=await participant('quote',{terms});
  const {typed,quoteDigest,market}=quote.result;
  assert.equal(market.minimumOutput,'1000000');
  assert.equal(market.surplus,'3600000');
  const file=join(dir,'credential.json'),quoteFile=join(dir,'quote.json'),proofFile=join(dir,'proof.json'),reviewFile=join(dir,'review.txt');
  writeFileSync(file,JSON.stringify(issued),{mode:0o600});
  writeFileSync(quoteFile,JSON.stringify(quote));
  const cli=join(__dirname,'participant-cli.cjs');
  const printed=await run(process.execPath,[cli,'print',file,reviewFile]);
  assert.equal(printed.stdout,'');
  const review=readFileSync(reviewFile,'utf8');
  assert.match(review,/Synthetic.*Sepolia/i);
  assert.match(review,/1\.25 test USDC/);
  assert.ok(!review.includes(String(credential.s)));
  assert.equal(statSync(reviewFile).mode&0o777,0o600);
  await run(process.execPath,[cli,'prove',file,quoteFile,proofFile]);
  const proof=JSON.parse(readFileSync(proofFile,'utf8'));
  assert.deepEqual(Object.keys(proof).sort(),['a','b','c','signals']);
  assert.equal(proof.signals[6],'1000000');
  assert.equal(proof.signals[7],String(BigInt(quoteDigest)>>128n));
  assert.ok(!JSON.stringify(proof).includes(String(credential.s)));
  assert.equal(statSync(proofFile).mode&0o777,0o600);
  const {r,s,v}=parseSignature(await lender.signTypedData({...typed,message:{recipient,advance:1000000n,
    amountIn:100000000000000n,deadline:2000n,nonce:21n}}));
  const rejected=await call('/participant/attach',{...base,terms:{...terms,advance:'999999'},dealId,proof,lenderSignature:{r,s,v:Number(v)}});
  assert.equal(rejected.status,422);
  assert.equal(deals.get(dealId),null);
  const attached=await participant('attach',{terms,dealId,proof,lenderSignature:{r,s,v:Number(v)}});
  const agent=await start(createAgentServer({client,deals}));
  const fetched=await agent('/tools',{method:'get_quote_and_proof',args:{dealId}});
  assert.equal(fetched.status,200);
  const exposed=await fetched.json();
  assert.deepEqual(exposed,attached);
  assert.equal(exposed.result.quoteDigest,quoteDigest);
  assert.ok(!JSON.stringify(exposed).includes(credential.s));
  assert.ok(!JSON.stringify(exposed).includes(credential.face));
  typed.message.advance='999999';
  writeFileSync(quoteFile,JSON.stringify(quote));
  await assert.rejects(run(process.execPath,[cli,'prove',file,quoteFile,join(dir,'bad.json')]));
});
