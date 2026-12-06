const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {privateKeyToAccount,generatePrivateKey}=require('viem/accounts');
const {openOnboardingStore,onboardingData,createOnboardingWorkflow}=require('./onboarding.cjs');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {createOnboardingServer}=require('./onboarding-http.cjs');

test('loopback onboarding checks signed JSON and only reconciles the original reviewed step',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-participant-'));
  const store=openOnboardingStore(join(dir,'claims.db'));
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const wallet=privateKeyToAccount(generatePrivateKey());
  const request={exporter:wallet.address,label:'test-exporter',nonce:'0x'+'12'.repeat(32),deadline:1200n};
  const signature=await wallet.signTypedData(onboardingData(request));
  const step={stage:'deploy_exporter_registry',from:wallet.address,nonce:7,gas:100n};
  let mined=false;
  const workflow=createOnboardingWorkflow({store,now:()=>1000n,review:async s=>s,
    plan:async()=>({steps:[step]}),recover:async()=>({status:mined?'success':'unknown'})});
  const server=createOnboardingServer(workflow);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const post=async(path,body)=>{
    const response=await fetch(`http://127.0.0.1:${server.address().port}${path}`,{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
    });
    return [response.status,await response.json()];
  };
  const body={request:{...request,deadline:'1200'},signature};
  assert.equal((await post('/onboarding/next',{...body,request:{...body.request,label:'changed'}}))[0],403);
  assert.equal((await post('/onboarding/next',{...body,registrar:wallet.address}))[0],400);
  const [status,preview]=await post('/onboarding/next',body);
  assert.equal(status,200);
  assert.equal(preview.result.step.gas,'100');
  const previewId=preview.result.previewId;
  const hash='0x'+'34'.repeat(32);
  assert.equal((await post('/onboarding/receipt',{...body,previewId:previewId+1,hash}))[0],409);
  assert.deepEqual(await post('/onboarding/receipt',{...body,previewId,hash}),[200,{result:{state:'unknown',hash}}]);
  assert.deepEqual(await post('/onboarding/next',body),[200,{result:{state:'unknown',hash}}]);
  mined=true;
  const requestReceipt={...body,previewId,hash};
  assert.deepEqual(await post('/onboarding/receipt',requestReceipt),[200,{result:{state:'success',hash}}]);
  assert.deepEqual(await post('/onboarding/receipt',requestReceipt),[200,{result:{state:'success',hash}}]);
  assert.equal((await post('/onboarding/receipt',{...requestReceipt,hash:'0x'+'35'.repeat(32)}))[0],409);
});
