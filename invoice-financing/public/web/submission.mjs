const address=/^0x[0-9a-f]{40}$/i, txHash=/^0x[0-9a-f]{64}$/i;
const hex=n=>'0x'+BigInt(n).toString(16);
const proxyStages=['deploy_exporter_registry','deploy_exporter_resolver'];
const factory='0xDa70306C98E97eCe36F997a21368e53298572991';

function createWriteJournal({wallet,storage,locks},kind){
  const settlement=kind==='settlement';
  const identity=settlement?'pairingId':'previewId';
  const key=({account},scope=kind)=>`scoped:sepolia:${scope}-pending:${account.toLowerCase()}`;
  const pending=context=>JSON.parse(storage.getItem(key(context))??'null');
  async function send(context,step){
    const {account}=context,id=context[identity];
    if(typeof account!=='string'||!address.test(account))throw Error('Connect the exporter wallet first.');
    const validStep=settlement?txHash.test(id)&&step.stage==='deploy_settlement'&&step.to===undefined&&
      step.expected?.namespace?.exporterOwner?.toLowerCase()===account.toLowerCase()&&
      step.expected?.config?.payout?.toLowerCase()===account.toLowerCase()&&step.data?.length<=98306:
      Number.isSafeInteger(id)&&id>0&&proxyStages.includes(step.stage)&&address.test(step.to)&&
      step.to.toLowerCase()===factory.toLowerCase();
    if(!validStep||step.chainId!==11155111||
      step.from?.toLowerCase()!==account.toLowerCase()||
      !/^0x(?:[0-9a-f]{2}){4,}$/i.test(step.data)||step.value!=='0'||
      !Number.isSafeInteger(step.nonce)||step.nonce<0)throw Error(`Expected a reviewed ${settlement?'settlement deployment':'exporter proxy transaction'}.`);
    for(const v of [step.gas,step.maxFeePerGas,step.maxPriorityFeePerGas,step.maxCost]){
      if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,19})$/.test(v))throw Error('Invalid reviewed fee.');
    }
    if(BigInt(step.gas)<=0n||BigInt(step.maxFeePerGas)<=0n||BigInt(step.maxPriorityFeePerGas)>BigInt(step.maxFeePerGas)||
      BigInt(step.gas)*BigInt(step.maxFeePerGas)!==BigInt(step.maxCost)||
      BigInt(step.maxCost)>(settlement?10000000000000000n:200000000000000n)){
      throw Error('Invalid reviewed fee ceiling.');
    }
    const execute=async()=>{
      const checkPending=()=>{
        if(pending(context)||storage.getItem(key(context,settlement?'exporter':'settlement'))){
          throw Error('Check the original transaction before sending another.');
        }
      };
      const checkWallet=async()=>{
        if(await wallet.request({method:'eth_chainId'})!=='0xaa36a7')throw Error('Reconnect to Sepolia.');
        const [current]=await wallet.request({method:'eth_accounts'});
        if(current?.toLowerCase()!==account.toLowerCase())throw Error('Exporter wallet changed.');
      };
      checkPending();await checkWallet();
      for(const state of ['latest','pending']){
        const nonce=await wallet.request({method:'eth_getTransactionCount',params:[account,state]});
        if(BigInt(nonce)!==BigInt(step.nonce))throw Error('The reviewed wallet nonce changed.');
      }
      await checkWallet();checkPending();
      storage.setItem(key(context),JSON.stringify({[identity]:id,hash:null}));
      try{
        const hash=await wallet.request({method:'eth_sendTransaction',params:[{
          from:step.from,...(!settlement&&{to:step.to}),data:step.data,value:'0x0',nonce:hex(step.nonce),gas:hex(step.gas),
          maxFeePerGas:hex(step.maxFeePerGas),maxPriorityFeePerGas:hex(step.maxPriorityFeePerGas)
        }]});
        if(!txHash.test(hash))throw Error('Invalid hash');
        const normalized=hash.toLowerCase();
        storage.setItem(key(context),JSON.stringify({[identity]:id,hash:normalized}));
        return normalized;
      }catch(error){
        if(error?.code===4001){storage.removeItem(key(context));throw Error('The wallet request was declined.');}
        throw Error('Wallet outcome unknown. Find the original transaction hash in your wallet activity before trying again.');
      }
    };
    return locks?locks.request(`scoped:sepolia:wallet-submit:${account.toLowerCase()}`,execute):execute();
  }
  return {pending,send,confirm(context,hash){
    const row=pending(context);
    if(row?.[identity]===context[identity]&&txHash.test(hash)&&(!row.hash||row.hash===hash.toLowerCase()))storage.removeItem(key(context));
  }};
}

export const createSubmission=options=>createWriteJournal(options,'exporter');
export const createSettlementSubmission=options=>createWriteJournal(options,'settlement');
