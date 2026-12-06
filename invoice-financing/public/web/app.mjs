import {createWalletFlow} from './wallet.mjs';

const provider=window.ethereum, wallet=provider&&createWalletFlow(provider);
const byId=id=>document.getElementById(id);
const connect=byId('connect'), switchChain=byId('switch'), modes=byId('modes');
const walletStatus=byId('wallet-status'), fundingStatus=byId('funding-status');
let active=0;

function render({state,account,mode}){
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
