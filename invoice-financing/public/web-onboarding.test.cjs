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
  assert.match(await (await fetch(url)).text(),/Exporter name/);
  const script=await fetch(url+'/onboarding.mjs');
  assert.match(script.headers.get('Content-Type'),/javascript/);
  assert.match(script.headers.get('Content-Security-Policy'),/connect-src 'self'/);
  assert.equal((await fetch(url+'/README.md')).status,404);
  assert.equal((await fetch(url+'/onboarding/next')).status,404);
});
