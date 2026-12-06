const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {groth16}=require('snarkjs');
const {createDemoIssuer}=require('../public/credential.cjs');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {once}=require('node:events');
const {createOnboardingServer}=require('../public/onboarding-http.cjs');

test('a strict-CSP browser worker proves the exact quote at the cap without sending a witness',async t=>{
  const proofDir=process.env.INVOICE_PROOF_DIR;
  assert.ok(proofDir);
  const server=createOnboardingServer({}, {serveWeb:true,proofDir});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
  const origin='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(origin+'/proof-worker.js')).status,200);
  assert.equal((await fetch(origin+'/proof/start.zkey')).status,404);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  t.after(()=>globalThis.curve_bn128?.terminate());
  const page=await browser.newPage();
  const requests=[];
  page.context().on('request',req=>requests.push([req.method(),req.url(),req.postData()]));
  await page.goto(origin+'/');
  assert.equal(await page.locator('#generate-proof').textContent({timeout:1500}),'Generate proof on this device');
  const issuer=await createDemoIssuer(Buffer.alloc(32,12));
  const asset='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
  const credential=Object.fromEntries(Object.entries(issuer.issue({face:1250000n,business:42n,asset}))
    .map(([k,v])=>[k,String(v)]));
  const deal={asset,business:'42',issuerX:credential.issuerX,issuerY:credential.issuerY,advance:'1000000',
    quoteDigest:'0x'+'12'.repeat(32)};
  const run=(deal)=>page.evaluate(({credential,deal})=>new Promise((resolve,reject)=>{
    const worker=new Worker('proof-worker.js');
    worker.onmessage=({data})=>{worker.terminate();resolve(data);};
    worker.onerror=()=>{worker.terminate();reject(Error('Browser proof worker unavailable'));};
    worker.postMessage({id:1,credential,deal});
  }),{credential,deal});
  const {proof}=await run(deal);
  assert.ok(proof);
  assert.deepEqual(proof.signals.slice(2),[credential.issuerX,credential.issuerY,'42',String(BigInt(asset)),
    '1000000',String(BigInt(deal.quoteDigest)>>128n),String(BigInt.asUintN(128,BigInt(deal.quoteDigest)))]);
  const key=JSON.parse(readFileSync(join(proofDir,'verification.json'),'utf8'));
  const native={pi_a:[...proof.a,'1'],pi_b:[...proof.b.map(([x,y])=>[y,x]),['1','0']],
    pi_c:[...proof.c,'1'],protocol:'groth16',curve:'bn128'};
  assert.equal(await groth16.verify(key,proof.signals,native),true);
  assert.equal(await groth16.verify(key,[...proof.signals.slice(0,-1),'0'],native),false);
  assert.ok((await run({...deal,advance:'1000001'})).error);
  assert.ok((await run({...deal,issuerX:'1'})).error);
  const network=requests.filter(([,url])=>/^https?:/.test(url));
  assert.ok(network.some(([,url])=>url===origin+'/proof/invoice.zkey'));
  assert.deepEqual(network.filter(([method,url,body])=>!['GET','HEAD'].includes(method)||
    !url.startsWith(origin+'/')||body).map(([method])=>method),[]);
  assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
});
