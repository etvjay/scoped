import {createWalletFlow} from './wallet.mjs';
import {createOnboardingFlow} from './onboarding.mjs';

const provider=window.ethereum, wallet=provider&&createWalletFlow(provider);
const byId=id=>document.getElementById(id);
const connect=byId('connect'), switchChain=byId('switch'), modes=byId('modes');
const walletStatus=byId('wallet-status'), fundingStatus=byId('funding-status');
let active=0;
let accountView, onboardingBusy=false, session=0, authorization;
const onboarding=provider&&createOnboardingFlow({wallet:provider});
const controls=byId('onboarding-controls'), status=byId('onboarding-status'), stepView=byId('onboarding-step');
const labelInput=byId('exporter-label'), form=byId('onboarding');
const clearOnboarding=()=>{
  session++;authorization=undefined;stepView.hidden=true;stepView.textContent='';
  byId('resume-id').value='';byId('resume-hash').value='';
  status.textContent='Choose a funding mode to continue.';
};
function updateControls(){
  controls.disabled=onboardingBusy||accountView?.state!=='ready'||!accountView.mode;
}

function render({state,account,mode}){
  if(accountView?.account!==account||accountView?.state!==state)clearOnboarding();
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
  stepView.hidden=true;stepView.textContent='';
  try{
    const auth=authorization?.request.label===label&&Number(authorization.request.deadline)>Date.now()/1000+10
      ?authorization:await onboarding.authorize(account,label);
    if(id!==session)return;
    authorization=auth;
    const result=resume?await onboarding.record(auth,byId('resume-id').value.trim(),byId('resume-hash').value.trim()):await onboarding.next(auth);
    if(id!==session)return;
    const {state,step,hash,previewId,digest}=result;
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
  }catch(error){if(id===session)status.textContent=error.message||'Onboarding is unavailable.';}
  finally{onboardingBusy=false;updateControls();}
}
form.addEventListener('submit',event=>{event.preventDefault();void reviewOnboarding(false);});
byId('resume').addEventListener('click',()=>{if(form.reportValidity())void reviewOnboarding(true);});
labelInput.addEventListener('input',()=>{clearOnboarding();});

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
