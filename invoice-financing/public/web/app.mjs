import {createWalletFlow} from './wallet.mjs';
import {createOnboardingFlow} from './onboarding.mjs';
import {createAppointmentSubmission,createFundingSubmission,createMintSubmission,createSettlementSubmission,createSubmission} from './submission.mjs';
import {createParticipantFlow,invoiceReview} from './participant.mjs';

const provider=window.ethereum, wallet=provider&&createWalletFlow(provider);
const byId=id=>document.getElementById(id);
const panels=[byId('financing'),byId('walkthrough')];
const badges=[byId('live-badge'),byId('replay-badge')];
const viewLinks=panels.map(panel=>document.querySelector(`#app-nav a[href="#${panel.id}"]`));
function showView(focus=false){
  const current=location.hash==='#walkthrough'?1:0;
  const changed=panels[current].hidden;
  panels.forEach((panel,index)=>{
    const active=index===current;
    panel.hidden=badges[index].hidden=!active;
    if(active)viewLinks[index].setAttribute('aria-current','page');
    else viewLinks[index].removeAttribute('aria-current');
  });
  if(focus&&changed){
    const heading=panels[current].querySelector('h1');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
}
showView();
window.addEventListener('hashchange',()=>showView(true));
document.querySelector('.skip').addEventListener('click',event=>{
  event.preventDefault();
  byId('main').focus();
});
const connect=byId('connect'), switchChain=byId('switch'), modes=byId('modes');
const walletStatus=byId('wallet-status'), fundingModeStatus=byId('funding-mode-status'), fundingStatus=byId('funding-status');
let active=0;
let accountView, onboardingBusy=false, session=0, authorization;
const onboarding=provider&&createOnboardingFlow({wallet:provider});
const controls=byId('onboarding-controls'), status=byId('onboarding-status'), stepView=byId('onboarding-step');
const labelInput=byId('exporter-label'), form=byId('onboarding');
const submitStep=byId('submit-step');
const walletJournal=provider&&navigator.locks&&{wallet:provider,storage:localStorage,locks:navigator.locks};
const submission=walletJournal&&createSubmission(walletJournal);
const settlementSubmission=walletJournal&&createSettlementSubmission(walletJournal);
const mintSubmission=walletJournal&&createMintSubmission(walletJournal);
const fundingSubmission=walletJournal&&createFundingSubmission(walletJournal);
const appointmentSubmission=walletJournal&&createAppointmentSubmission(walletJournal);
const recoveryPanel=byId('wallet-recovery'),recoveryForm=byId('wallet-recovery-form');
const recoveryHash=byId('wallet-recovery-hash'),recoveryStatus=byId('wallet-recovery-status');
let recoveryChoice,recoveryBusy=false;
function updateRecovery(){
  const account=accountView?.state==='ready'?accountView.account:null;
  const flow=account&&[fundingSubmission,appointmentSubmission].find(item=>item?.pending({account})?.reviewed);
  if(account!==recoveryChoice?.account||flow!==recoveryChoice?.flow){
    recoveryHash.value=flow?.pending({account})?.hash??'';
  }
  recoveryChoice=flow?{account,flow}:undefined;
  recoveryPanel.hidden=!flow;
  recoveryForm.querySelector('button').disabled=recoveryBusy;
}
recoveryForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!recoveryChoice||recoveryBusy)return;
  const {account,flow}=recoveryChoice;
  recoveryBusy=true;updateRecovery();
  const current=()=>accountView?.account===account&&accountView?.state==='ready';
  try{
    const outcome=await flow.recover({account},recoveryHash.value.trim());
    if(current())recoveryStatus.textContent={
      unknown:'Original transaction was not found. Do not resend.',
      pending:'Original transaction is pending. Do not resend.',
      success:'Original transaction mined successfully. Recheck funding or appointment state.',
      reverted:'Original transaction reverted. Review the current state before trying again.'
    }[outcome];
  }catch(error){if(current())recoveryStatus.textContent=error.message;}
  finally{recoveryBusy=false;updateControls();}
});
const participant=createParticipantFlow(), pairingPanel=byId('pairing'), pairingForm=byId('pairing-form');
const pairingControls=byId('pairing-controls'), roles=byId('byo-roles');
const pairingStatus=byId('pairing-status'), pairingStep=byId('pairing-step'), settlementHash=byId('settlement-hash');
const submitSettlement=byId('submit-settlement');
const mintPanel=byId('mint-panel'),mintHash=byId('mint-hash'),mintStatus=byId('mint-status'),submitMint=byId('submit-mint');
let mintReview,mintBusy=false;
const fundingPanel=byId('funding-panel'),fundingStep=byId('funding-step'),submitFunding=byId('submit-funding');
let fundingReview,fundingBusy=false;
let settlementReview;
let pairingSession=0, pairingBusy=false, registered=false;
const invoicePanel=byId('invoice'), invoiceForm=byId('invoice-form'), invoiceControls=byId('invoice-controls');
const invoiceStatus=byId('invoice-status'), invoiceCopy=byId('invoice-copy'), printInvoice=byId('print-invoice');
const downloadCredential=byId('download-credential');
let pairedId, invoiceBusy=false, privateCredential;
const quotePanel=byId('quote'), quoteForm=byId('quote-form'), quoteControls=byId('quote-controls');
const quoteStatus=byId('quote-status'), quoteView=byId('quote-view'), proofControls=byId('proof-controls');
const proofForm=byId('proof-form'), proofFields=byId('proof-fields');
const generateProof=byId('generate-proof');
let proofWorker;
fetch('./proof/manifest.json').then(response=>{
  if(response.ok&&response.headers.get('content-type')?.startsWith('application/json'))generateProof.hidden=false;
}).catch(()=>{});
const appointmentPanel=byId('appointment'), appointmentForm=byId('appointment-form');
const appointmentFields=byId('appointment-fields'), appointmentStatus=byId('appointment-status'), appointmentView=byId('appointment-view');
const submitAppointment=byId('submit-appointment');
let appointmentReview,appointmentBusy=false;
const closePanel=byId('close'), closeForm=byId('close-form'), closeFields=byId('close-fields');
const closeDealId=byId('close-deal-id'), closeStatus=byId('close-status'), closeView=byId('close-view');
let closeBusy=false;
let quoteEpoch=0, quoteBusy=false, quoteReview, pairedSettlement;
let review;
const resetReview=()=>{review=undefined;submitStep.hidden=true;};
function clearAppointment(){
  appointmentStatus.textContent='';appointmentView.hidden=true;appointmentView.textContent='';
  appointmentReview=undefined;submitAppointment.hidden=true;
}
function confirmPassedAppointment(result){
  if(!appointmentSubmission)return;
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key?.startsWith('scoped:sepolia:appointment-pending:'))continue;
    const row=JSON.parse(localStorage.getItem(key));
    if(row?.hash&&!row.reviewed&&row.agentName!==undefined&&
      (result.state==='appointed'||result.step?.stage!==row.stage)){
      appointmentSubmission.confirm({account:key.slice('scoped:sepolia:appointment-pending:'.length),
        agentName:row.agentName,stage:row.stage},row.hash);
    }
  }
}
function clearClose(){
  closeStatus.textContent='';closeView.hidden=true;closeView.textContent='';
}
function clearQuoteReview(){
  proofWorker?.cancel();
  quoteEpoch++;quoteReview=undefined;quoteStatus.textContent='';
  quoteView.hidden=true;quoteView.textContent='';proofControls.hidden=true;proofForm.reset();
  appointmentPanel.hidden=true;appointmentForm.reset();clearAppointment();
  byId('download-agent-handoff').hidden=true;
}
function clearInvoiceCopy(){
  privateCredential=undefined;downloadCredential.hidden=true;
  invoiceCopy.hidden=true;invoiceCopy.textContent='';printInvoice.hidden=true;
  quotePanel.hidden=true;quoteForm.reset();clearQuoteReview();
}
function resetInvoice(){
  pairedId=undefined;pairedSettlement=undefined;invoicePanel.hidden=true;invoiceForm.reset();invoiceStatus.textContent='';
  clearInvoiceCopy();
}
function resetPairing(preserveMint=false){
  pairingSession++;
  if(!preserveMint){
    mintReview=undefined;mintPanel.hidden=true;byId('mint-step').textContent='';mintStatus.textContent='';
    fundingReview=undefined;fundingPanel.hidden=true;fundingStep.hidden=true;fundingStep.textContent='';
  }
  settlementReview=undefined;submitSettlement.hidden=true;
  pairingStep.hidden=true;pairingStep.textContent='';settlementHash.value='';
  mintHash.value='';
  pairingStatus.textContent='';
  resetInvoice();
}
const clearOnboarding=(preserveMint=false)=>{
  session++;authorization=undefined;resetReview();stepView.hidden=true;stepView.textContent='';
  registered=false;pairingPanel.hidden=true;pairingForm.reset();resetPairing(preserveMint);
  closePanel.hidden=true;closeForm.reset();clearClose();
  byId('resume-id').value='';byId('resume-hash').value='';
  status.textContent='Choose a funding mode to continue.';
};
function updateControls(){
  updateRecovery();
  controls.disabled=onboardingBusy||accountView?.state!=='ready'||!accountView.mode;
  pairingControls.disabled=controls.disabled||!registered||pairingBusy;
  invoiceControls.disabled=pairingControls.disabled||!pairedId||invoiceBusy;
  quoteControls.disabled=invoiceControls.disabled||!privateCredential||quoteBusy;
  proofFields.disabled=quoteControls.disabled||!quoteReview||quoteReview.attached;
  appointmentFields.disabled=quoteControls.disabled||!quoteReview?.attached;
  submitAppointment.hidden=!appointmentReview||appointmentBusy||
    !!appointmentSubmission?.pending(appointmentReview.context);
  closeFields.disabled=controls.disabled||!registered||closeBusy;
  roles.disabled=roles.hidden=accountView?.mode!=='byo';
  const current=accountView?.state==='ready'?accountView.account.toLowerCase():null;
  const owner=mintReview?.context.account.toLowerCase(),exporter=mintReview?.context.exporter.toLowerCase();
  mintPanel.hidden=!owner||(current!==owner&&current!==exporter);
  submitMint.hidden=mintPanel.hidden||current!==owner||mintBusy||!!mintSubmission?.pendingFor(mintReview?.context.exporter);
  const fundOwner=fundingReview?.context.account.toLowerCase();
  fundingPanel.hidden=!fundOwner;
  submitFunding.hidden=fundingPanel.hidden||current!==fundOwner||fundingBusy||!!fundingSubmission?.pending(fundingReview.context);
}
function confirmPassedFunding(dealId,state){
  if(!fundingSubmission)return;
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key?.startsWith('scoped:sepolia:funding-pending:'))continue;
    const row=JSON.parse(localStorage.getItem(key));
    if(row?.hash&&!row.reviewed&&row.fundingKey?.startsWith(dealId+':')){
      const stage=row.fundingKey.slice(dealId.length+1);
      if((stage==='wrap_weth'?'wrap_required':'transfer_required')!==state){
        fundingSubmission.confirm({account:key.slice('scoped:sepolia:funding-pending:'.length),dealId,stage},row.hash);
      }
    }
  }
}

function render({state,account,mode}){
  if(accountView?.account!==account||accountView?.state!==state)clearOnboarding(true);
  else if(accountView.mode!==mode)resetPairing();
  accountView={state,account,mode};
  updateControls();
  switchChain.hidden=state!=='wrong_network';
  modes.disabled=state!=='ready';
  for(const input of modes.querySelectorAll('input'))input.checked=input.value===mode;
  walletStatus.textContent=state==='ready'?`Connected to Sepolia as ${account}.`:
    state==='wrong_network'?'Wrong network. Switch to Sepolia to continue.':'Connect a browser wallet to continue.';
  fundingModeStatus.textContent=mode==='sandbox'?'Sandbox selected. No funds have been reserved.':
    mode==='byo'?'Bring your own selected. No funds have moved.':'No mode selected.';
}

async function update(action,button){
  const id=++active;
  clearOnboarding(true);
  modes.disabled=true;
  controls.disabled=true;
  if(button)button.disabled=true;
  try{
    const state=await action();
    if(id===active)render(state);
  }catch{
    if(id!==active)return;
    render(wallet.invalidate());
    walletStatus.textContent='Wallet request failed or was declined. Reconnect to retry.';
  }finally{if(button)button.disabled=false;}
}

async function reviewOnboarding(resume){
  if(controls.disabled)return;
  const id=session, label=labelInput.value.trim(), account=accountView.account;
  onboardingBusy=true;updateControls();status.textContent='Checking onboarding…';
  registered=false;pairingPanel.hidden=true;resetPairing();
  closePanel.hidden=true;clearClose();
  resetReview();
  stepView.hidden=true;stepView.textContent='';
  try{
    const auth=authorization?.request.label===label&&Number(authorization.request.deadline)>Date.now()/1000+10
      ?authorization:await onboarding.authorize(account,label);
    if(id!==session)return;
    authorization=auth;
    const pending=submission?.pending({account});
    const resumeId=byId('resume-id'), resumeHash=byId('resume-hash');
    if(pending&&!resume){
      byId('resume-id').closest('details').open=true;
      resumeId.value=String(pending.previewId);
      if(pending.hash)resumeHash.value=pending.hash;
      status.textContent='Check the original transaction before sending another.';
      return;
    }
    if(pending&&resume&&(String(pending.previewId)!==resumeId.value.trim()||
      (pending.hash&&pending.hash!==resumeHash.value.trim().toLowerCase()))){
      throw Error('Use the original preview ID and transaction hash.');
    }
    const submittedHash=resume?resumeHash.value.trim().toLowerCase():null;
    const result=resume?await onboarding.record(auth,resumeId.value.trim(),submittedHash):await onboarding.next(auth);
    if(id!==session)return;
    const {state,step,hash,previewId,digest}=result;
    registered=state==='registered';pairingPanel.hidden=!registered;
    closePanel.hidden=!registered;
    status.textContent=state==='registered'?'Exporter name registered.':
      state==='success'?'Transaction verified. Review the next step.':
      state==='wallet_review'?'Review the exact unsigned step. No transaction was sent.':
      state==='approval_required'?'The registrar step needs operator approval.':
      `Onboarding status: ${state}. ${hash?'Keep this original hash; do not resend.':''}`;
    if(step||hash){
      stepView.textContent=JSON.stringify({previewId,step,hash,digest},null,2);
      stepView.hidden=false;
    }
    if(Number.isSafeInteger(previewId))byId('resume-id').value=String(previewId);
    if(typeof hash==='string')byId('resume-hash').value=hash;
    if(resume&&state==='success'&&pending&&hash===submittedHash){
      submission.confirm({account,previewId:pending.previewId},hash);
    }
    if(submission&&!pending&&state==='wallet_review'&&['deploy_exporter_registry','deploy_exporter_resolver'].includes(step?.stage)){
      review={context:{account,label,previewId},step};submitStep.hidden=false;
    }
  }catch(error){if(id===session)status.textContent=error.message||'Onboarding is unavailable.';}
  finally{onboardingBusy=false;updateControls();}
}
submitStep.addEventListener('click',async()=>{
  if(controls.disabled||!review)return;
  const id=session,{context,step}=review;
  resetReview();onboardingBusy=true;updateControls();
  try{
    const hash=await submission.send(context,step);
    if(id===session){
      byId('resume-id').closest('details').open=true;
      byId('resume-id').value=String(context.previewId);byId('resume-hash').value=hash;
      status.textContent='Use Check original transaction to verify the result. Do not resend.';
    }
  }catch(error){if(id===session)status.textContent=error.message;}
  finally{onboardingBusy=false;updateControls();}
});
form.addEventListener('submit',event=>{event.preventDefault();void reviewOnboarding(false);});
byId('resume').addEventListener('click',()=>{if(form.reportValidity())void reviewOnboarding(true);});
labelInput.addEventListener('input',()=>{clearOnboarding();});

async function reviewPairing(action){
  if(pairingControls.disabled)return;
  const id=++pairingSession, {mode,account}=accountView, label=labelInput.value.trim();
  const selected=Object.fromEntries([...roles.querySelectorAll('input')].map(input=>[input.name,input.value.trim()]));
  const original=(action==='mint'?mintHash:settlementHash).value.trim().toLowerCase();
  pairingBusy=true;updateControls();
  settlementReview=undefined;submitSettlement.hidden=true;
  resetInvoice();
  pairingStep.hidden=true;pairingStep.textContent='';pairingStatus.textContent='Checking pairing…';
  try{
    const pendingMint=mintSubmission?.pendingFor(account);
    if(pendingMint&&action!=='mint'){
      mintHash.closest('details').open=true;
      if(pendingMint.hash)mintHash.value=pendingMint.hash;
      pairingStatus.textContent='Check the original mint transaction before reviewing another step.';
      return;
    }
    if(action==='mint'&&pendingMint?.hash&&pendingMint.hash!==original)throw Error('Use the original mint transaction hash.');
    const pending=settlementSubmission?.pending({account});
    if(pending&&action==='pair'){
      settlementHash.closest('details').open=true;
      if(pending.hash)settlementHash.value=pending.hash;
      pairingStatus.textContent='Check the original settlement transaction before sending another.';
      return;
    }
    if(action==='settlement'&&pending?.hash&&pending.hash!==original)throw Error('Use the original settlement transaction hash.');
    const auth=Number(authorization?.request.deadline)>Date.now()/1000+10
      ?authorization:await onboarding.authorize(account,label);
    if(id!==pairingSession)return;
    authorization=auth;
    const result=await participant[action](auth,mode,selected,original);
    if(id!==pairingSession)return;
    const {state,step,hash,pairingId,settlement}=result;
    pairingStatus.textContent=state==='minted'?'Mint verified. Review pairing to continue to settlement.':
      state==='wallet_review'?'Review the exact unsigned pairing step. No transaction was sent.':
      state==='paired'?'Settlement verified. No funds have been reserved.':
      state==='onboarding_required'?'Verify exporter onboarding again.':
      `Pairing status: ${state}. ${hash?'Keep this original hash; do not resend.':''}`;
    if(state==='onboarding_required'){registered=false;return;}
    if(step||hash||settlement){
      pairingStep.textContent=JSON.stringify({pairingId,step,hash,settlement},null,2);pairingStep.hidden=false;
    }
    if(hash)(action==='mint'||state==='minted'?mintHash:settlementHash).value=hash;
    if(state==='minted'){
      if(pendingMint?.pairingId===pairingId&&hash===original)mintSubmission.confirm(pendingMint,hash);
      mintReview=undefined;byId('mint-step').textContent='';mintStatus.textContent='';
    }
    if(state==='paired'&&pending?.pairingId===pairingId&&hash===original){
      settlementSubmission.confirm({account,pairingId},hash);
    }
    if(state==='paired'&&pairingId){pairedId=pairingId;pairedSettlement=settlement;invoicePanel.hidden=false;}
    if(settlementSubmission&&state==='wallet_review'&&step?.stage==='deploy_settlement'&&step.from?.toLowerCase()===account.toLowerCase()){
      settlementReview={context:{account,pairingId},step};submitSettlement.hidden=false;
    }
    if(mintSubmission&&state==='wallet_review'&&step?.stage==='mint_governed'){
      mintReview={context:{account:step.from,exporter:account,pairingId},step};
      byId('mint-step').textContent=JSON.stringify({pairingId,step},null,2);
      mintStatus.textContent='Switch your wallet to the reviewed lender owner if needed. After sending, switch back to the exporter and check the original mint hash.';
    }
  }catch(error){
    if(id!==pairingSession)return;
    pairingStatus.textContent=mode==='sandbox'&&error.message==='Sandbox pairing is disabled'
      ?'Sandbox is unavailable. Choose Bring your own to continue.':error.message||'Pairing is unavailable.';
  }finally{pairingBusy=false;updateControls();}
}
submitSettlement.addEventListener('click',async()=>{
  if(pairingControls.disabled||!settlementReview)return;
  const id=pairingSession,{context,step}=settlementReview;
  settlementReview=undefined;submitSettlement.hidden=true;pairingBusy=true;updateControls();
  try{
    const hash=await settlementSubmission.send(context,step);
    if(id!==pairingSession)return;
    settlementHash.closest('details').open=true;
    settlementHash.value=hash;
    pairingStatus.textContent='Check the original settlement transaction. Do not resend.';
  }catch(error){if(id===pairingSession)pairingStatus.textContent=error.message;}
  finally{pairingBusy=false;updateControls();}
});
submitMint.addEventListener('click',async()=>{
  if(submitMint.hidden||mintBusy||!mintReview)return;
  const request=mintReview,{context,step}=request;
  mintBusy=true;updateControls();
  try{
    const hash=await mintSubmission.send(context,step);
    if(request!==mintReview)return;
    mintHash.closest('details').open=true;mintHash.value=hash;
    mintStatus.textContent='Submitted. Return to the exporter wallet and check the original mint receipt. Do not resend.';
  }catch(error){if(request===mintReview)mintStatus.textContent=error.message;}
  finally{mintBusy=false;updateControls();}
});
pairingForm.addEventListener('submit',event=>{event.preventDefault();void reviewPairing('pair');});
byId('check-settlement').addEventListener('click',()=>{if(pairingForm.reportValidity())void reviewPairing('settlement');});
byId('check-mint').addEventListener('click',()=>{if(pairingForm.reportValidity())void reviewPairing('mint');});
roles.addEventListener('input',()=>resetPairing());

invoiceForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(invoiceControls.disabled)return;
  const id=pairingSession, pair=pairedId, {account}=accountView;
  const face=byId('invoice-face').value.trim();
  invoiceBusy=true;updateControls();
  clearInvoiceCopy();
  invoiceStatus.textContent='Requesting a synthetic invoice…';
  try{
    const auth=Number(authorization?.request.deadline)>Date.now()/1000+10
      ?authorization:await onboarding.authorize(account,labelInput.value.trim());
    if(id!==pairingSession||pair!==pairedId)return;
    authorization=auth;
    const {credential}=await participant.issue(auth,pair,face);
    if(id!==pairingSession||pair!==pairedId)return;
    invoiceCopy.textContent=invoiceReview(credential);
    privateCredential=credential;
    invoiceCopy.hidden=false;printInvoice.hidden=false;downloadCredential.hidden=false;
    quotePanel.hidden=false;
    invoiceStatus.textContent='Synthetic invoice issued. Keep the printable copy and credential private.';
  }catch(error){
    if(id===pairingSession&&pair===pairedId)invoiceStatus.textContent=error.message||'Invoice is unavailable.';
  }finally{invoiceBusy=false;updateControls();}
});
printInvoice.addEventListener('click',()=>{if(!invoicePanel.hidden&&!invoiceCopy.hidden)window.print();});
function downloadJson(filename,value){
  const file=new Blob([JSON.stringify(value)],{type:'application/json'});
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const downloadResult=(filename,result)=>downloadJson(filename,{result});
downloadCredential.addEventListener('click',()=>{
  if(!invoicePanel.hidden&&privateCredential)downloadResult('credential.json',{credential:privateCredential});
});

async function withQuoteContext(run,statusView=quoteStatus){
  if(quoteControls.disabled)return;
  const epoch=quoteEpoch, pair=pairedId, {account}=accountView;
  const current=()=>epoch===quoteEpoch&&pair===pairedId;
  quoteBusy=true;updateControls();
  try{
    const auth=Number(authorization?.request.deadline)>Date.now()/1000+10
      ?authorization:await onboarding.authorize(account,labelInput.value.trim());
    if(!current())return;
    authorization=auth;
    await run({auth,pair,current});
  }catch(error){if(current())statusView.textContent=error.message||'Action unavailable.';}
  finally{quoteBusy=false;updateControls();}
}
quoteForm.addEventListener('input',()=>{clearQuoteReview();updateControls();});
quoteForm.addEventListener('submit',event=>{
  event.preventDefault();
  if(quoteControls.disabled)return;
  clearQuoteReview();quoteStatus.textContent='Checking quote and market…';
  const advance=byId('quote-advance').value.trim(), amountIn=byId('quote-input').value.trim();
  const nonce=crypto.getRandomValues(new Uint8Array(32)).reduce((n,x)=>(n<<8n)|BigInt(x),0n).toString();
  const deadline=String(Math.floor(Date.now()/1000)+1800), settlement=pairedSettlement;
  void withQuoteContext(async({auth,pair,current})=>{
    const result=await participant.quote(auth,pair,{advance,amountIn,deadline,nonce});
    if(!current())return;
    if(result.typed?.domain?.chainId!==11155111||typeof settlement!=='string'||
      result.typed.domain.verifyingContract?.toLowerCase()!==settlement.toLowerCase()){
      throw Error('Quote does not match the verified Sepolia settlement.');
    }
    quoteReview={result,dealId:'sep-'+crypto.randomUUID(),attached:false};
    quoteView.textContent=JSON.stringify(result,null,2);quoteView.hidden=false;proofControls.hidden=false;
    quoteStatus.textContent='Quote reviewed. No funds have been reserved.';
  });
});
byId('download-quote').addEventListener('click',()=>{
  if(!quotePanel.hidden&&quoteReview)downloadResult('quote.json',quoteReview.result);
});
async function readUpload(id,max){
  const [file]=byId(id).files;
  if(!file||file.size>max)throw Error('Select the requested small JSON file.');
  try{return JSON.parse(await file.text());}catch{throw Error('Select a valid JSON file.');}
}
generateProof.addEventListener('click',()=>{
  if(proofFields.disabled||!quoteReview||!privateCredential)return;
  const saved=quoteReview,credential=privateCredential,epoch=quoteEpoch;
  quoteBusy=true;updateControls();
  quoteStatus.textContent='Generating proof on this device…';
  void (async()=>{
    try{
      saved.localProof=await new Promise((resolve,reject)=>{
        const worker=new Worker('./proof-worker.js');
        const finish=(proof)=>{
          worker.terminate();
          clearTimeout(timer);
          proofWorker=undefined;
          if(proof)resolve(proof);
          else reject(Error('Could not generate a proof for this quote. Check the terms or use the local CLI.'));
        };
        const timer=setTimeout(()=>finish(),120000);
        proofWorker={cancel:()=>finish()};
        worker.onmessage=({data})=>finish(data.id===epoch?data.proof:undefined);
        worker.onerror=()=>finish();
        worker.postMessage({id:epoch,credential,deal:{asset:credential.asset,business:credential.business,
          issuerX:credential.issuerX,issuerY:credential.issuerY,advance:saved.result.typed.message.advance,
          quoteDigest:saved.result.quoteDigest}});
      });
      if(epoch===quoteEpoch){
        byId('proof-file').value='';
        quoteStatus.textContent='Local proof ready. Add the lender signature to attach it.';
      }
    }catch(error){if(epoch===quoteEpoch)quoteStatus.textContent=error.message;}
    finally{quoteBusy=false;updateControls();}
  })();
});
proofForm.addEventListener('submit',event=>{
  event.preventDefault();
  if(proofFields.disabled||!quoteReview)return;
  const saved=quoteReview;
  quoteStatus.textContent='Checking the proof and lender signature…';
  void withQuoteContext(async({auth,pair,current})=>{
    const [proof,lenderSignature]=await Promise.all([byId('proof-file').files.length||!saved.localProof
      ?readUpload('proof-file',4096):saved.localProof,readUpload('lender-signature',512)]);
    if(!current())return;
    const result=await participant.attach(auth,pair,saved.result,saved.dealId,lenderSignature,proof);
    if(!current())return;
    if(result.dealId!==saved.dealId||result.quoteDigest!==saved.result.quoteDigest)throw Error('Could not verify the attachment response.');
    saved.attached=true;proofForm.reset();
    saved.handoff={chainId:11155111,dealId:saved.dealId,
      exporterName:`${auth.request.label}.invoice-financing-sandbox.eth`,
      settlement:pairedSettlement,quoteDigest:saved.result.quoteDigest};
    byId('download-agent-handoff').hidden=false;
    appointmentPanel.hidden=false;
    closeDealId.value=saved.dealId;clearClose();
    quoteStatus.textContent=`Proof verified. Deal ID: ${saved.dealId}. No payment has been sent.`;
  });
});
byId('download-agent-handoff').addEventListener('click',()=>{
  if(quoteReview?.attached)downloadJson('agent-handoff.json',quoteReview.handoff);
});
appointmentForm.addEventListener('input',clearAppointment);
appointmentForm.addEventListener('submit',event=>{
  event.preventDefault();
  if(appointmentFields.disabled)return;
  clearAppointment();appointmentStatus.textContent='Checking current ENS authority…';
  const agentName=byId('agent-name').value.trim(),{account}=accountView;
  void withQuoteContext(async({auth,current})=>{
    const result=await participant.appointment(auth,agentName);
    if(!current())return;
    const {state,agent,signer,step,endpoint,blockNumber}=result;
    appointmentStatus.textContent=state==='appointed'?'Appointment verified at the displayed block.':
      state==='wallet_review'?'Review the unsigned appointment step. No transaction was sent.':
      'Verify exporter onboarding again before appointing an agent.';
    if(state==='appointed'||state==='wallet_review'){
      appointmentView.textContent=JSON.stringify({agent,signer,step,endpoint,blockNumber},null,2);
      appointmentView.hidden=false;
    }
    confirmPassedAppointment(result);
    if(state==='wallet_review'&&step?.from?.toLowerCase()===account.toLowerCase()){
      appointmentReview={context:{account,agentName,to:step.to},step};
      appointmentStatus.textContent='Review the exact unsigned appointment step. After sending, check the appointment again; do not resend.';
    }
  },appointmentStatus);
});
submitAppointment.addEventListener('click',async()=>{
  if(submitAppointment.hidden||appointmentBusy||!appointmentReview)return;
  const request=appointmentReview,{context,step}=request;
  appointmentBusy=true;updateControls();
  try{
    const hash=await appointmentSubmission.send(context,step);
    if(request!==appointmentReview)return;
    appointmentStatus.textContent='Submitted. Check the appointment again to verify the mined step; do not resend.';
    appointmentView.textContent=JSON.stringify({submittedHash:hash,step},null,2);appointmentView.hidden=false;
  }catch(error){if(request===appointmentReview)appointmentStatus.textContent=error.message;}
  finally{appointmentBusy=false;updateControls();}
});

const closeMessages={
  unavailable:'Close journal is not configured.',
  not_submitted:'No close has been journaled for this deal.',
  approval_required:'Awaiting operator approval. No payout has been verified.',
  submitted:'Close submitted. Payout is not yet verified.',
  unverified:'Original transaction outcome is unverified. Do not resend.',
  denied:'Close denied. No payout was verified.',
  confirmed:'Payout verified on Sepolia.'
};
const fundingMessages={
  sandbox_unavailable:'Sandbox is unavailable. Choose Bring your own for a new pairing.',
  sandbox_exhausted:'Sandbox capacity exhausted. Choose Bring your own for a new pairing.',
  sandbox_approval_required:'Sandbox funding requires separate operator approval. Nothing was reserved.',
  policy_required:'Configure and verify the lender policy before funding this deal.',
  allowance_required:'The lender owner must authorize exactly the reviewed allowance.',
  wrap_required:'Review the exact WETH wrapping step. No transaction was sent.',
  transfer_required:'Review the exact WETH transfer. No transaction was sent.',
  funding_unknown:'Funding is unverified. Keep the original hash and do not resend.',
  reserved:'A sandbox reservation exists; funding is not verified.',
  funded:'Sandbox funding was recorded; current readiness has not been verified.',
  ready:'Funding is ready at the displayed block.',
  spent:'The sandbox funding was spent.',
  reclaimed:'The unused sandbox funding was reclaimed.',
  expired_unfunded:'The sandbox reservation expired without funding.',
  deal_consumed:'The quote or invoice proof was already consumed. Do not fund it again.',
  quote_expired:'The quote expired.'
};
async function checkClose(action){
  if(closeFields.disabled||!closeForm.reportValidity())return;
  const generation=session, dealId=closeDealId.value.trim(), {account}=accountView;
  const current=()=>generation===session&&registered&&dealId===closeDealId.value.trim();
  closeBusy=true;updateControls();clearClose();closeStatus.textContent='Checking the deal…';
  try{
    const auth=Number(authorization?.request.deadline)>Date.now()/1000+10
      ?authorization:await onboarding.authorize(account,labelInput.value.trim());
    if(!current())return;
    authorization=auth;
    const result=await participant.close(auth,dealId,action);
    if(!current())return;
    if(action==='preview'){
      if(result.dealId!==dealId||!['ready','not_ready'].includes(result.funding))throw Error('Close preview could not be verified.');
      closeStatus.textContent=result.funding==='ready'?'Funding is ready at the displayed block. No payment was sent.':
        'Funding is not ready at the displayed block.';
    }else if(action==='funding'){
      if(!Object.hasOwn(fundingMessages,result.state))throw Error('Unknown funding result.');
      closeStatus.textContent=fundingMessages[result.state];
      confirmPassedFunding(dealId,result.state);
      if((result.state==='wrap_required'||result.state==='transfer_required')&&result.step){
        const stage=result.state==='wrap_required'?'wrap_weth':'transfer_weth';
        fundingReview={context:{account:result.step.from,dealId,stage},step:result.step};
        fundingStep.hidden=false;fundingStep.textContent=JSON.stringify(result.step,null,2);
        fundingStatus.textContent='Switch your wallet to the reviewed lender owner if needed. After sending, switch back to the exporter wallet and re-run Review next funding step.';
      }
    }else{
      if(!Object.hasOwn(closeMessages,result.state))throw Error('Unknown close result.');
      closeStatus.textContent=closeMessages[result.state];
    }
    closeView.textContent=JSON.stringify(result,null,2);closeView.hidden=false;
  }catch(error){
    if(current())closeStatus.textContent=error.message==='authority_changed'?'Agent authority changed. Recheck the named appointment.':
      error.message||'Could not verify the close.';
  }finally{closeBusy=false;updateControls();}
}
closeForm.addEventListener('submit',event=>{event.preventDefault();void checkClose('preview');});
closeDealId.addEventListener('input',clearClose);
byId('check-close').addEventListener('click',()=>void checkClose('result'));
byId('review-funding').addEventListener('click',()=>void checkClose('funding'));
submitFunding.addEventListener('click',async()=>{
  if(submitFunding.hidden||fundingBusy||!fundingReview)return;
  const request=fundingReview,{context,step}=request;
  fundingBusy=true;updateControls();
  try{
    await fundingSubmission.send(context,step);
    if(request!==fundingReview)return;
    fundingStatus.textContent='Submitted. Switch back to the exporter wallet and re-run Review next funding step. Check the original transaction; do not resend.';
  }catch(error){if(request===fundingReview)fundingStatus.textContent=error.message;}
  finally{fundingBusy=false;updateControls();}
});

if(!wallet){
  connect.disabled=true;
  walletStatus.textContent='No browser wallet detected. The verified example is still available above.';
}else{
  connect.addEventListener('click',()=>update(wallet.connect,connect));
  switchChain.addEventListener('click',()=>update(wallet.switchChain,switchChain));
  modes.addEventListener('change',event=>render(wallet.chooseFunding(event.target.value)));
  for(const event of ['accountsChanged','chainChanged','disconnect']){
    provider.on?.(event,()=>{
      active++;
      if(event==='disconnect')resetPairing();
      render(wallet.invalidate());
      if(event!=='disconnect')void update(wallet.refresh);
    });
  }
}
