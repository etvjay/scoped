import {createWalletFlow} from './wallet.mjs';
import {createOnboardingFlow} from './onboarding.mjs';
import {createSubmission} from './submission.mjs';
import {createParticipantFlow,invoiceReview} from './participant.mjs';

const provider=window.ethereum, wallet=provider&&createWalletFlow(provider);
const byId=id=>document.getElementById(id);
const connect=byId('connect'), switchChain=byId('switch'), modes=byId('modes');
const walletStatus=byId('wallet-status'), fundingStatus=byId('funding-status');
let active=0;
let accountView, onboardingBusy=false, session=0, authorization;
const onboarding=provider&&createOnboardingFlow({wallet:provider});
const controls=byId('onboarding-controls'), status=byId('onboarding-status'), stepView=byId('onboarding-step');
const labelInput=byId('exporter-label'), form=byId('onboarding');
const submitStep=byId('submit-step');
const submission=provider&&navigator.locks&&createSubmission({wallet:provider,storage:localStorage,locks:navigator.locks});
const participant=createParticipantFlow(), pairingPanel=byId('pairing'), pairingForm=byId('pairing-form');
const pairingControls=byId('pairing-controls'), roles=byId('byo-roles');
const pairingStatus=byId('pairing-status'), pairingStep=byId('pairing-step'), settlementHash=byId('settlement-hash');
let pairingSession=0, pairingBusy=false, registered=false;
const invoicePanel=byId('invoice'), invoiceForm=byId('invoice-form'), invoiceControls=byId('invoice-controls');
const invoiceStatus=byId('invoice-status'), invoiceCopy=byId('invoice-copy'), printInvoice=byId('print-invoice');
const downloadCredential=byId('download-credential');
let pairedId, invoiceBusy=false, privateCredential;
let review;
const resetReview=()=>{review=undefined;submitStep.hidden=true;};
function clearInvoiceCopy(){
  privateCredential=undefined;downloadCredential.hidden=true;
  invoiceCopy.hidden=true;invoiceCopy.textContent='';printInvoice.hidden=true;
}
function resetInvoice(){
  pairedId=undefined;invoicePanel.hidden=true;invoiceForm.reset();invoiceStatus.textContent='';
  clearInvoiceCopy();
}
function resetPairing(){
  pairingSession++;
  pairingStep.hidden=true;pairingStep.textContent='';settlementHash.value='';
  pairingStatus.textContent='';
  resetInvoice();
}
const clearOnboarding=()=>{
  session++;authorization=undefined;resetReview();stepView.hidden=true;stepView.textContent='';
  registered=false;pairingPanel.hidden=true;pairingForm.reset();resetPairing();
  byId('resume-id').value='';byId('resume-hash').value='';
  status.textContent='Choose a funding mode to continue.';
};
function updateControls(){
  controls.disabled=onboardingBusy||accountView?.state!=='ready'||!accountView.mode;
  pairingControls.disabled=controls.disabled||!registered||pairingBusy;
  invoiceControls.disabled=pairingControls.disabled||!pairedId||invoiceBusy;
  roles.disabled=roles.hidden=accountView?.mode!=='byo';
}

function render({state,account,mode}){
  if(accountView?.account!==account||accountView?.state!==state)clearOnboarding();
  else if(accountView.mode!==mode)resetPairing();
  accountView={state,account,mode};
  updateControls();
  switchChain.hidden=state!=='wrong_network';
  modes.disabled=state!=='ready';
  for(const input of modes.querySelectorAll('input'))input.checked=input.value===mode;
  walletStatus.textContent=state==='ready'?`Connected to Sepolia as ${account}.`:
    state==='wrong_network'?'Wrong network. Switch to Sepolia to continue.':'Connect a browser wallet to continue.';
  fundingStatus.textContent=mode==='sandbox'?'Sandbox selected. No funds have been reserved.':
    mode==='byo'?'Bring your own selected. No funds have moved.':'No mode selected.';
}

async function update(action,button){
  const id=++active;
  clearOnboarding();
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
  const original=settlementHash.value.trim();
  pairingBusy=true;updateControls();
  resetInvoice();
  pairingStep.hidden=true;pairingStep.textContent='';pairingStatus.textContent='Checking pairing…';
  try{
    const auth=Number(authorization?.request.deadline)>Date.now()/1000+10
      ?authorization:await onboarding.authorize(account,label);
    if(id!==pairingSession)return;
    authorization=auth;
    const result=await participant[action](auth,mode,selected,original);
    if(id!==pairingSession)return;
    const {state,step,hash,pairingId,settlement}=result;
    pairingStatus.textContent=state==='wallet_review'?'Review the exact unsigned pairing step. No transaction was sent.':
      state==='paired'?'Settlement verified. No funds have been reserved.':
      state==='onboarding_required'?'Verify exporter onboarding again.':
      `Pairing status: ${state}. ${hash?'Keep this original hash; do not resend.':''}`;
    if(state==='onboarding_required'){registered=false;return;}
    if(step||hash||settlement){
      pairingStep.textContent=JSON.stringify({pairingId,step,hash,settlement},null,2);pairingStep.hidden=false;
    }
    if(hash)settlementHash.value=hash;
    if(state==='paired'&&pairingId){pairedId=pairingId;invoicePanel.hidden=false;}
  }catch(error){
    if(id!==pairingSession)return;
    pairingStatus.textContent=mode==='sandbox'&&error.message==='Sandbox pairing is disabled'
      ?'Sandbox is unavailable. Choose Bring your own to continue.':error.message||'Pairing is unavailable.';
  }finally{pairingBusy=false;updateControls();}
}
pairingForm.addEventListener('submit',event=>{event.preventDefault();void reviewPairing('pair');});
byId('check-settlement').addEventListener('click',()=>{if(pairingForm.reportValidity())void reviewPairing('settlement');});
roles.addEventListener('input',resetPairing);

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
    invoiceStatus.textContent='Synthetic invoice issued. Keep the printable copy and credential private.';
  }catch(error){
    if(id===pairingSession&&pair===pairedId)invoiceStatus.textContent=error.message||'Invoice is unavailable.';
  }finally{invoiceBusy=false;updateControls();}
});
printInvoice.addEventListener('click',()=>{if(!invoicePanel.hidden&&!invoiceCopy.hidden)window.print();});
downloadCredential.addEventListener('click',()=>{
  if(invoicePanel.hidden||!privateCredential)return;
  const file=new Blob([JSON.stringify({result:{credential:privateCredential}})],{type:'application/json'});
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;link.download='credential.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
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
      render(wallet.invalidate());
      if(event!=='disconnect')void update(wallet.refresh);
    });
  }
}
