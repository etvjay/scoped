const address=/^0x[0-9a-f]{40}$/i, txHash=/^0x[0-9a-f]{64}$/i;
const hex=n=>'0x'+BigInt(n).toString(16);
const proxyStages=['deploy_exporter_registry','deploy_exporter_resolver'];
const factory='0xDa70306C98E97eCe36F997a21368e53298572991';
const governedFactory='0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8';
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
const mintLink=exporter=>`scoped:sepolia:mint-signer:${exporter.toLowerCase()}`;
const WETH='0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14';
const maxWeth=100000000000000n;

const utf8=value=>[...new TextEncoder().encode(value)].map(x=>x.toString(16).padStart(2,'0')).join('');
const APPOINTMENT_SELECTORS={set_agent_pointer:'0xc7279f88',unregister_delegate:'0xa02b161e',
  register_delegate:'0x85f3e643'};

function validAppointment({account,agentName,to},step){
  if(typeof agentName!=='string'||!agentName||agentName.length>253||!address.test(step.to)||/^0x0{40}$/i.test(step.to)||!same(step.to,to)||
    typeof step.value!=='string'||step.value!=='0')return false;
  const data=step.data??'';
  if(step.stage==='set_agent_pointer'){
    if(!data.startsWith(APPOINTMENT_SELECTORS.set_agent_pointer))return false;
    return data.toLowerCase().includes(utf8(agentName))&&data.includes(utf8('invoice-financing.agent'));
  }
  if(step.stage==='unregister_delegate'){
    if(!data.startsWith(APPOINTMENT_SELECTORS.unregister_delegate)||!/^0xa02b161e[0-9a-f]{64}$/i.test(data))return false;
    return BigInt('0x'+data.slice(10))>0n;
  }
  if(step.stage!=='register_delegate'||!data.startsWith(APPOINTMENT_SELECTORS.register_delegate)||
    !/^0x85f3e643[0-9a-f]{512}$/i.test(data))return false;
  const w=data.slice(10).match(/.{64}/g);
  return /^0{62}c0$/.test(w[0])&&address.test('0x'+w[1].slice(24))&&!/^0x0{40}$/i.test('0x'+w[1].slice(24))&&
    /^0{64}$/.test(w[2])&&/^0{64}$/.test(w[3])&&/^0{64}$/.test(w[4])&&BigInt('0x'+w[5])>0n&&
    BigInt('0x'+w[6])===11n&&w[7].startsWith('72656365697661626c6573');
}

function validFunding({dealId,stage},step){
  if(typeof dealId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(dealId)||step.stage!==stage||
    !same(step.to,WETH)||typeof step.value!=='string'||!/^(0|[1-9][0-9]{0,19})$/.test(step.value))return false;
  const value=BigInt(step.value);
  if(value>maxWeth)return false;
  if(stage==='wrap_weth')return value>0n&&step.data==='0xd0e30db0';
  if(stage!=='transfer_weth'||value!==0n||!/^0xa9059cbb[0-9a-f]{128}$/i.test(step.data))return false;
  const to='0x'+step.data.slice(34,74),amount=BigInt('0x'+step.data.slice(74));
  return address.test(to)&&!/^0x0{40}$/i.test(to)&&!same(to,step.from)&&amount>0n&&amount<=maxWeth;
}

function validMint({account,exporter,pairingId},step){
  const {expected:x,data}=step;
  if(!txHash.test(pairingId)||!address.test(exporter)||!same(step.to,governedFactory)||step.stage!=='mint_governed'||
    !/^0x38c1cb58[0-9a-f]{384}$/i.test(data)||!same(x?.exporter,exporter)||!same(x?.owner,account)||
    !same(x?.pairingId,pairingId)||!address.test(x?.governed)||!address.test(x?.broadcaster)||!address.test(x?.recovery)||
    new Set([account,x.broadcaster,x.recovery].map(a=>a.toLowerCase())).size!==3||step.gas!=='100000000')return false;
  const [owner,broadcaster,recovery,delay,index,salt]=data.slice(10).match(/.{64}/g);
  const word=a=>'0'.repeat(24)+a.slice(2).toLowerCase();
  return owner.toLowerCase()===word(account)&&broadcaster.toLowerCase()===word(x.broadcaster)&&
    recovery.toLowerCase()===word(x.recovery)&&BigInt('0x'+delay)===86400n&&BigInt('0x'+index)===0n&&same('0x'+salt,pairingId);
}

function createWriteJournal({wallet,storage,locks},kind){
  const settlement=kind==='settlement',mint=kind==='mint',funding=kind==='funding',appointment=kind==='appointment';
  const identity=settlement||mint?'pairingId':funding?'fundingKey':'previewId';
  const transaction=settlement?'settlement deployment':mint?'governed mint':funding?'WETH funding step':
    appointment?'appointment step':'exporter proxy transaction';
  const key=({account},scope=kind)=>`scoped:sepolia:${scope}-pending:${account.toLowerCase()}`;
  const pending=context=>JSON.parse(storage.getItem(key(context))??'null');
  function pendingFor(exporter){
    if(!address.test(exporter))return null;
    const account=storage.getItem(mintLink(exporter));
    if(!address.test(account))return null;
    const row=pending({account});
    return row&&same(row.exporter,exporter)?{...row,account}:null;
  }
  async function send(context,step){
    const {account}=context,id=funding?context.dealId+':'+context.stage:context[identity];
    if(typeof account!=='string'||!address.test(account))throw Error('Connect the exporter wallet first.');
    const validStep=mint?validMint(context,step):funding?validFunding(context,step):
      appointment?validAppointment(context,step):
      settlement?txHash.test(id)&&step.stage==='deploy_settlement'&&step.to===undefined&&
      step.expected?.namespace?.exporterOwner?.toLowerCase()===account.toLowerCase()&&
      step.expected?.config?.payout?.toLowerCase()===account.toLowerCase()&&step.data?.length<=98306:
      Number.isSafeInteger(id)&&id>0&&proxyStages.includes(step.stage)&&address.test(step.to)&&
      step.to.toLowerCase()===factory.toLowerCase();
    if(!validStep||step.chainId!==11155111||
      step.from?.toLowerCase()!==account.toLowerCase()||
      !/^0x(?:[0-9a-f]{2}){4,}$/i.test(step.data)||(!funding&&step.value!=='0')||
      !Number.isSafeInteger(step.nonce)||step.nonce<0)throw Error(`Expected a reviewed ${transaction}.`);
    for(const v of [step.gas,step.maxFeePerGas,step.maxPriorityFeePerGas,step.maxCost]){
      if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,19})$/.test(v))throw Error('Invalid reviewed fee.');
    }
    if(BigInt(step.gas)<=0n||BigInt(step.maxFeePerGas)<=0n||BigInt(step.maxPriorityFeePerGas)>BigInt(step.maxFeePerGas)||
      BigInt(step.gas)*BigInt(step.maxFeePerGas)+BigInt(step.value)!==BigInt(step.maxCost)||
      BigInt(step.maxCost)>(settlement?10000000000000000n:mint?2000000000000000n:
        funding?300000000000000n:appointment?500000000000000n:200000000000000n)){
      throw Error('Invalid reviewed fee ceiling.');
    }
    const execute=async()=>{
      const checkPending=()=>{
        if(['exporter','settlement','mint','funding','appointment'].some(scope=>storage.getItem(key(context,scope)))||
          (mint&&pendingFor(context.exporter))){
          throw Error('Check the original transaction before sending another.');
        }
      };
      const checkWallet=async()=>{
        if(await wallet.request({method:'eth_chainId'})!=='0xaa36a7')throw Error('Reconnect to Sepolia.');
        const [current]=await wallet.request({method:'eth_accounts'});
        if(!same(current,account))throw Error(mint||funding?'Lender wallet changed.':'Exporter wallet changed.');
      };
      checkPending();await checkWallet();
      for(const state of ['latest','pending']){
        const nonce=await wallet.request({method:'eth_getTransactionCount',params:[account,state]});
        if(BigInt(nonce)!==BigInt(step.nonce))throw Error('The reviewed wallet nonce changed.');
      }
      await checkWallet();checkPending();
      const row={[identity]:id,hash:null,...(mint&&{exporter:context.exporter}),
        ...((funding||appointment)&&{reviewed:{from:step.from,to:step.to,data:step.data,
          value:hex(step.value),nonce:hex(step.nonce)}}),
        ...(appointment&&{agentName:context.agentName,stage:step.stage})};
      if(mint)storage.setItem(mintLink(context.exporter),account);
      storage.setItem(key(context),JSON.stringify(row));
      try{
        const hash=await wallet.request({method:'eth_sendTransaction',params:[{
          from:step.from,...(!settlement&&{to:step.to}),data:step.data,value:hex(step.value),nonce:hex(step.nonce),gas:hex(step.gas),
          maxFeePerGas:hex(step.maxFeePerGas),maxPriorityFeePerGas:hex(step.maxPriorityFeePerGas)
        }]});
        if(!txHash.test(hash))throw Error('Invalid hash');
        const normalized=hash.toLowerCase();
        storage.setItem(key(context),JSON.stringify({...row,hash:normalized}));
        return normalized;
      }catch(error){
        if(error?.code===4001){
          storage.removeItem(key(context));
          if(mint)storage.removeItem(mintLink(context.exporter));
          throw Error('The wallet request was declined.');
        }
        throw Error('Wallet outcome unknown. Find the original transaction hash in your wallet activity before trying again.');
      }
    };
    const locked=()=>locks?locks.request(`scoped:sepolia:wallet-submit:${account.toLowerCase()}`,execute):execute();
    return mint&&locks?locks.request(`scoped:sepolia:mint-exporter:${context.exporter.toLowerCase()}`,locked):locked();
  }
  async function recover(context,hash){
    const {account}=context;
    if(!address.test(account??'')||!txHash.test(hash??''))throw Error('Enter the original transaction hash.');
    hash=hash.toLowerCase();
    const checkWallet=async()=>{
      const [current]=await wallet.request({method:'eth_accounts'});
      if(!same(current,account)||await wallet.request({method:'eth_chainId'})!=='0xaa36a7'){
        throw Error('Reconnect the original signer on Sepolia.');
      }
    };
    const check=async()=>{
      const row=pending(context);
      if(!row?.reviewed)throw Error('No recoverable review is saved for this wallet.');
      if(row.hash&&row.hash!==hash)throw Error('Use the original transaction hash.');
      await checkWallet();
      const get=method=>wallet.request({method,params:[hash]});
      const tx=await get('eth_getTransactionByHash');
      if(!tx)return 'unknown';
      const r=row.reviewed;
      const quantity=(value,expected)=>typeof value==='string'&&/^0x[0-9a-f]+$/i.test(value)&&BigInt(value)===BigInt(expected);
      if(!same(tx.hash,hash)||!same(tx.from,r.from)||!same(tx.to,r.to)||!same(tx.input,r.data)||
        !quantity(tx.value,r.value)||!quantity(tx.nonce,r.nonce)||
        (tx.chainId!=null&&!quantity(tx.chainId,'0xaa36a7'))){
        throw Error('Transaction does not match the original reviewed step.');
      }
      const receipt=await get('eth_getTransactionReceipt');
      await checkWallet();
      if(receipt){
        if(!same(receipt.transactionHash,hash)||!same(receipt.from,r.from)||!same(receipt.to,r.to)||
          !txHash.test(receipt.blockHash??'')||!same(tx.blockHash,receipt.blockHash)||
          !['0x0','0x1'].includes(receipt.status))throw Error('Receipt does not match the original reviewed step.');
        storage.removeItem(key(context));
        return receipt.status==='0x1'?'success':'reverted';
      }
      storage.setItem(key(context),JSON.stringify({...row,hash}));
      return 'pending';
    };
    return locks.request(`scoped:sepolia:wallet-submit:${account.toLowerCase()}`,check);
  }
  return {pending,...(mint&&{pendingFor}),...((funding||appointment)&&{recover}),send,confirm(context,hash){
    const row=pending(context),id=funding?context.dealId+':'+context.stage:context[identity];
    if(row?.[identity]===id&&txHash.test(hash)&&(!row.hash||row.hash===hash.toLowerCase())&&
      (!mint||same(row.exporter,context.exporter))&&(!appointment||(same(row.agentName,context.agentName)&&row.stage===context.stage))){
      storage.removeItem(key(context));
      if(mint)storage.removeItem(mintLink(context.exporter));
    }
  }};
}

export const createSubmission=options=>createWriteJournal(options,'exporter');
export const createSettlementSubmission=options=>createWriteJournal(options,'settlement');
export const createMintSubmission=options=>createWriteJournal(options,'mint');
export const createFundingSubmission=options=>createWriteJournal(options,'funding');
export const createAppointmentSubmission=options=>createWriteJournal(options,'appointment');
