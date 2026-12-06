const labelPattern=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const addressPattern=/^0x[0-9a-f]{40}$/i;
const hashPattern=/^0x[0-9a-f]{64}$/i;
const root='invoice-financing-sandbox.eth';
const registry='0x31Afe028210b32cc40E3cd77E252bd345d0b1864';
const domain={name:'Invoice Financing Exporter Onboarding',version:'1',chainId:11155111,verifyingContract:registry};
const fields=entries=>entries.map(([name,type])=>({name,type}));

export async function postJson(path,body){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
    credentials:'same-origin',redirect:'error',cache:'no-store',body:JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok)throw Error(data.error??'Service unavailable');
  return data.result;
}

export function createOnboardingFlow({wallet,post=postJson}){
  return {
    async authorize(exporter,label){
      if(!labelPattern.test(label))throw Error('Use a lowercase exporter label with letters, digits, or hyphens.');
      if(!addressPattern.test(exporter)||/^0x0{40}$/i.test(exporter))throw Error('Connect the exporter wallet first.');
      const current=async()=>{
        const [account]=await wallet.request({method:'eth_accounts'});
        if(account?.toLowerCase()!==exporter.toLowerCase()||(await wallet.request({method:'eth_chainId'}))!=='0xaa36a7'){
          throw Error('Reconnect the exporter wallet on Sepolia.');
        }
      };
      await current();
      const nonce='0x'+Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
      const deadline=String(Math.floor(Date.now()/1000)+600);
      const data={domain,primaryType:'OnboardExporter',types:{
        EIP712Domain:fields([['name','string'],['version','string'],['chainId','uint256'],['verifyingContract','address']]),
        OnboardExporter:fields([['exporter','address'],['name','string'],['nonce','bytes32'],['deadline','uint64']])
      },message:{exporter,name:`${label}.${root}`,nonce,deadline}};
      const signature=await wallet.request({method:'eth_signTypedData_v4',params:[exporter,JSON.stringify(data)]});
      await current();
      if(!/^0x[0-9a-f]{130}$/i.test(signature))throw Error('Wallet returned an invalid authorization.');
      return {request:{exporter,label,nonce,deadline},signature};
    },
    next:auth=>post('/onboarding/next',auth),
    async record(auth,id,hash){
      const previewId=Number(id);
      if(!/^[1-9][0-9]*$/.test(id)||!Number.isSafeInteger(previewId)||!hashPattern.test(hash)){
        throw Error('Enter the original transaction hash and its positive preview ID.');
      }
      return post('/onboarding/receipt',{...auth,previewId,hash:hash.toLowerCase()});
    }
  };
}
