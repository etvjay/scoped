const sepolia='0xaa36a7';
const disconnected=()=>({state:'disconnected',account:null,mode:null});

export function createWalletFlow(provider){
  let view=disconnected(), revision=0;
  function invalidate(){
    revision++;
    view=disconnected();
    return view;
  }
  async function refresh(method){
    const current=++revision;
    view=disconnected();
    try{
      const [account]=await provider.request({method});
      if(current!==revision)return view;
      if(!/^0x[0-9a-f]{40}$/i.test(account)||/^0x0{40}$/i.test(account))return view;
      const chainId=await provider.request({method:'eth_chainId'});
      if(current===revision)view={state:chainId===sepolia?'ready':'wrong_network',account,mode:null};
      return view;
    }catch(error){
      if(current!==revision)return view;
      throw error;
    }
  }
  return {
    invalidate,
    connect:()=>refresh('eth_requestAccounts'),
    refresh:()=>refresh('eth_accounts'),
    async switchChain(){
      const current=revision;
      await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:sepolia}]});
      if(current!==revision)return view;
      return refresh('eth_accounts');
    },
    chooseFunding(mode){
      if(view.state!=='ready')throw Error('Connect to Sepolia before choosing funding');
      if(mode!=='byo'&&mode!=='sandbox')throw Error('Unknown funding mode');
      view={...view,mode};
      return view;
    }
  };
}
