const v=require('viem');
const {sepolia}=require('viem/chains');
const blox=require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const {validateProof,termsOnly}=require('./deal.cjs');
const {quoteData,acceptanceData,verifySignature}=require('./signing.cjs');
const {verifyOnSepolia}=require('./chain.cjs');
const {gate}=require('./execution.cjs');
const authority=v.parseAbi(['function currentDelegate() view returns(address)']);

// Call with a verified, server-owned deal and pairing. No caller-supplied target
// or execution calldata is accepted. The returned payload is not broadcast.
async function prepareCloseAuthorization(client,{deal,acceptance,blockNumber,innerGas,maxGasPrice}){
  if(await client.getChainId()!==sepolia.id||deal.chainId!==sepolia.id)throw Error('Expected Sepolia');
  if(typeof blockNumber!=='bigint'||blockNumber<0n||typeof innerGas!=='bigint'||innerGas<=0n||
    typeof maxGasPrice!=='bigint'||maxGasPrice<=0n)throw Error('Invalid close preview parameters');
  const {settlement,governed,lenderOwner,lenderAgent,broadcaster}=deal.config;
  const roles=[governed,lenderOwner,lenderAgent,broadcaster].map(address=>v.getAddress(address));
  if(roles.includes(v.zeroAddress)||new Set(roles).size!==roles.length)throw Error('Expected separate governed roles');
  const [block,delegate]=await Promise.all([
    client.getBlock({blockNumber}),
    client.readContract({address:settlement,abi:authority,functionName:'currentDelegate',blockNumber})
  ]);
  const terms=termsOnly(deal.terms), signable={chainId:sepolia.id,settlement,terms};
  const quoteDigest=await verifySignature(quoteData(signable,block.timestamp),deal.lenderSignature,lenderOwner);
  if(quoteDigest!==deal.quoteDigest)throw Error('Quote digest mismatch');
  if(delegate===v.zeroAddress)throw Error('authority_changed');
  const proof=await validateProof({deal,proof:deal.proof,now:block.timestamp,blockNumber},
    (p,at,verifier)=>verifyOnSepolia(client,p,at,verifier));
  await verifySignature(acceptanceData({...signable,quoteDigest,invoiceTag:proof.signals[0]}),acceptance,delegate);
  const call=v.encodeFunctionData({abi:gate,functionName:'close',args:[terms,deal.lenderSignature,acceptance,proof]});
  const prepared=await prepareGovernedAuthorization(client,{
    stage:'close',functionName:'requestAndApproveExecution',target:settlement,
    operationType:v.keccak256(v.toHex('INVOICE_CLOSE')),executionSelector:call.slice(0,10),executionParams:'0x'+call.slice(10),
    governed,broadcaster,signer:lenderAgent,readerAccount:lenderOwner,deadline:terms.deadline,maxGasPrice,innerGas,blockNumber
  });
  return {...prepared,delegate,quoteDigest};
}

// For trusted backend operations only, never exposed as arbitrary meta-tx signing.
async function prepareGovernedAuthorization(client,o){
  const {governed,broadcaster,signer:signerAddress,readerAccount,blockNumber,innerGas,maxGasPrice,deadline}=o;
  if(typeof blockNumber!=='bigint'||blockNumber<0n||![innerGas,maxGasPrice,deadline].every(x=>typeof x==='bigint'&&x>0n)){
    throw Error('Invalid governed authorization limits');
  }
  const sdk=await import('@bloxchain/sdk');
  const abi=blox.find(x=>x.type==='function'&&x.name===o.functionName);
  if(!abi)throw Error('Unknown Bloxchain handler');
  const txParams=sdk.MetaTransactionBuilder.createTxParams(signerAddress,o.target,0n,innerGas,
    o.operationType,o.executionSelector,o.executionParams);
  const params=sdk.MetaTransactionBuilder.createMetaTxParams(governed,v.toFunctionSelector(abi),sdk.TxAction.SIGN_META_REQUEST_AND_APPROVE,
    deadline,maxGasPrice,signerAddress,BigInt(sepolia.id));
  const reader={readContract:args=>client.readContract({...args,blockNumber})};
  const signer=new sdk.MetaTransactionSigner(reader,{account:readerAccount},governed,sepolia);
  const unsigned=await signer.createUnsignedMetaTransactionForNew(txParams,params);
  const typedData=await signer.buildTypedData(unsigned);
  if(v.hashTypedData(typedData)!==unsigned.message)throw Error('Bloxchain typed data mismatch');
  for(const [key,value] of Object.entries(txParams)){
    if(String(unsigned.txRecord.params[key]).toLowerCase()!==String(value).toLowerCase()){
      throw Error('Bloxchain execution scope mismatch');
    }
  }
  for(const [key,value] of Object.entries(params)){
    if(key!=='nonce'&&String(unsigned.params[key]).toLowerCase()!==String(value).toLowerCase()){
      throw Error('Bloxchain signature scope mismatch');
    }
  }
  return {message:unsigned.message,typedData,unsigned,broadcaster,blockNumber,stage:o.stage,functionName:o.functionName};
}

async function completeCloseAuthorization(prepared,signature){
  if(prepared.stage!=='close'||prepared.functionName!=='requestAndApproveExecution')throw Error('Expected a close authorization');
  return completeGovernedAuthorization(prepared,signature);
}

async function completeGovernedAuthorization(prepared,signature){
  if(!v.isAddressEqual(await v.recoverAddress({hash:prepared.message,signature}),prepared.unsigned.params.signer)){
    throw Error('Wrong governed authorization signer');
  }
  const data=v.encodeFunctionData({abi:blox,functionName:prepared.functionName,args:[{...prepared.unsigned,signature}]});
  return {chainId:sepolia.id,stage:prepared.stage,from:prepared.broadcaster,
    to:prepared.unsigned.params.handlerContract,data,value:0n};
}

module.exports={prepareCloseAuthorization,completeCloseAuthorization,prepareGovernedAuthorization,completeGovernedAuthorization};
