const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {generatePrivateKey,privateKeyToAccount}=require('viem/accounts');
const {onboardingData,openOnboardingStore}=require('./onboarding.cjs');

test('wallet authorization binds the name; a claimed label and wallet survive concurrent requests and restart',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'exporter-onboarding-'));
  const file=join(dir,'claims.db');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const first=openOnboardingStore(file),second=openOnboardingStore(file);
  try{
    const wallet=privateKeyToAccount(generatePrivateKey()),other=privateKeyToAccount(generatePrivateKey());
    const request={exporter:wallet.address,label:'fresh-exporter',nonce:'0x'+'ab'.repeat(32),deadline:1300n};
    const sig=await wallet.signTypedData(onboardingData(request));
    await assert.rejects(first.claim({...request,label:'changed'},sig,1000n),/signer/i);
    await assert.rejects(first.claim(request,sig,1300n),/expired/i);
    const rival={...request,exporter:other.address};
    const rivalSig=await other.signTypedData(onboardingData(rival));
    const results=await Promise.allSettled([first.claim(request,sig,1000n),second.claim(rival,rivalSig,1000n)]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    const winning=results[0].status==='fulfilled'?request:rival;
    const winningSig=winning===request?sig:rivalSig;
    assert.deepEqual(await second.claim(winning,winningSig,1001n),{exporter:winning.exporter,label:winning.label});
    const sameWallet={...winning,label:'different-label'};
    const signer=winning===request?wallet:other;
    await assert.rejects(second.claim(sameWallet,await signer.signTypedData(onboardingData(sameWallet)),1000n),/claimed/i);
    const renewed={...winning,deadline:1600n,nonce:'0x'+'bc'.repeat(32)};
    assert.deepEqual(await second.claim(renewed,await signer.signTypedData(onboardingData(renewed)),1400n),
      {exporter:winning.exporter,label:winning.label});
  }finally{first.close();second.close();}
  const reopened=openOnboardingStore(file);
  try{assert.equal(reopened.get('fresh-exporter').label,'fresh-exporter');}finally{reopened.close();}
});

test('a persisted transaction preview cannot be replaced or advanced on an uncertain receipt',async t=>{
  const {createOnboardingWorkflow}=require('./onboarding.cjs');
  const wallet=privateKeyToAccount(generatePrivateKey());
  const request={exporter:wallet.address,label:'resume',nonce:'0x'+'ab'.repeat(32),deadline:1300n};
  const signature=await wallet.signTypedData(onboardingData(request));
  const dir=mkdtempSync(join(tmpdir(),'exporter-workflow-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'claims.db');
  let store=openOnboardingStore(file);
  const step={stage:'deploy_exporter_registry',from:wallet.address,to:wallet.address,nonce:7,value:0n,gas:42n};
  let state='unknown', plans=0;
  try{
    const workflow=()=>createOnboardingWorkflow({store,now:()=>1000n,
      plan:async()=>({state:'proxy_setup',steps:[{...step,nonce:7+plans++}]}),
      review:async s=>s,recover:async()=>({status:state})});
    const auth={request,signature};
    const preview=await workflow().next(auth);
    assert.equal(preview.state,'wallet_review');
    assert.deepEqual(preview.step,step);
    const {previewId}=preview;
    const hash='0x'+'34'.repeat(32);
    assert.deepEqual(await workflow().record({...auth,previewId,hash}),{state:'unknown',hash});
    store.close();
    store=openOnboardingStore(file);
    assert.deepEqual(await workflow().next(auth),{state:'unknown',hash});
    await assert.rejects(workflow().record({...auth,previewId,hash:'0x'+'56'.repeat(32)}),/original hash/i);
    assert.equal(plans,1);
    state='success';
    assert.equal((await workflow().next(auth)).step.nonce,8);
  }finally{store.close();}
});
