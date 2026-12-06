const {test}=require('node:test');
const assert=require('node:assert/strict');
const {hashTypedData}=require('viem');
const {onboardingData}=require('./onboarding.cjs');
const {createOnboardingServer}=require('./onboarding-http.cjs');
const {once}=require('node:events');

test('browser signs the same onboarding message the backend verifies and resumes with the original hash',async()=>{
  const {createOnboardingFlow}=await import('./web/onboarding.mjs');
  const exporter='0x0000000000000000000000000000000000000001';
  const hash='0x'+'21'.repeat(32), signature='0x'+'11'.repeat(65), sent=[];
  let typed;
  const wallet={request:async({method,params})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_accounts')return [exporter];
    assert.equal(method,'eth_signTypedData_v4');assert.equal(params[0],exporter);
    typed=JSON.parse(params[1]);return signature;
  }};
  const flow=createOnboardingFlow({wallet,post:async(path,body)=>{sent.push({path,body});return {state:'pending',hash};}});
  const auth=await flow.authorize(exporter,'fixture');
  const expected=onboardingData({...auth.request,deadline:BigInt(auth.request.deadline)});
  assert.equal(hashTypedData(typed),hashTypedData(expected));
  assert.equal(auth.signature,signature);
  await flow.record(auth,'7',hash);
  await flow.next(auth);
  assert.deepEqual(sent,[{path:'/onboarding/receipt',body:{...auth,previewId:7,hash}},
    {path:'/onboarding/next',body:auth}]);
  await assert.rejects(flow.record(auth,'0',hash),/original transaction hash/);
  await assert.rejects(flow.authorize(exporter,'INVALID'),/label/);
});

test('the opt-in preview serves only the browser files and existing onboarding routes',async t=>{
  const server=createOnboardingServer({}, {serveWeb:true});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url=`http://127.0.0.1:${server.address().port}`;
  const page=await fetch(url);
  const html=await page.text();
  assert.match(html,/Exporter name/);
  assert.match(html,/<html lang="en" data-theme="dark">/);
  assert.match(html,/<aside class="sidebar">/);
  assert.match(html,/<main id="main" tabindex="-1" class="workspace">/);
  assert.match(html,/href="styles.css"/);
  assert.match(html,/src="theme.js"/);
  assert.match(page.headers.get('Content-Security-Policy'),/font-src 'self'/);
  for(const asset of ['styles.css','site.css','theme.js','site.js','style.css','vendor/Geist.woff2','vendor/GeistMono.woff2']){
    assert.equal((await fetch(url+'/'+asset)).status,200,asset);
  }
  const script=await fetch(url+'/onboarding.mjs');
  assert.match(script.headers.get('Content-Type'),/javascript/);
  assert.match(script.headers.get('Content-Security-Policy'),/connect-src 'self'/);
  assert.equal((await fetch(url+'/README.md')).status,404);
  assert.equal((await fetch(url+'/onboarding/next')).status,404);
});

test('the loopback entry point only forwards participant paths when explicitly configured',async t=>{
  const forwarded=[];
  const server=createOnboardingServer({}, {serveWeb:true,participant:(req,res)=>{
    forwarded.push(req.url);res.writeHead(204);res.end();
  }});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}`;
  const post=path=>fetch(base+path,{method:'POST'});
  assert.equal((await post('/participant/pair')).status,204);
  assert.equal((await post('/participant/unknown')).status,404);
  assert.equal((await fetch(base+'/participant/pair')).status,404);
  assert.deepEqual(forwarded,['/participant/pair']);
});

test('pairing uses fixed sandbox roles, includes BYO addresses only in BYO, and preserves the original settlement hash',async()=>{
  const {createParticipantFlow}=await import('./web/participant.mjs');
  const calls=[],flow=createParticipantFlow({post:async(...args)=>{calls.push(args);return {state:'paired'};}});
  const authorization={request:{exporter:'0x'+'01'.repeat(20)}};
  const roles=Object.fromEntries(['lenderOwner','lenderAgent','broadcaster','recovery'].map((name,i)=>[name,'0x'+`0${i+1}`.repeat(20)]));
  await flow.pair(authorization,'sandbox',roles);
  await flow.pair(authorization,'byo',roles);
  const hash='0x'+'ab'.repeat(32);
  await flow.settlement(authorization,'byo',roles,hash);
  assert.deepEqual(calls,[['/participant/pair',{authorization,mode:'sandbox'}],['/participant/pair',{authorization,mode:'byo',...roles}],
    ['/participant/settlement',{authorization,mode:'byo',...roles,hash}]]);
  await assert.rejects(flow.pair(authorization,'byo',{}),/address/);
  await assert.rejects(flow.settlement(authorization,'sandbox',{},'0x0'),/hash/);
});
