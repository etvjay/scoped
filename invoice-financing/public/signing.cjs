const v=require('viem');
const {termsOnly}=require('./deal.cjs');
const HALF_ORDER=0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0n;

function domain({chainId,settlement}){
  if(chainId!==11155111)throw Error('Expected Sepolia');
  const verifyingContract=v.getAddress(settlement);
  if(verifyingContract===v.zeroAddress)throw Error('Expected settlement address');
  return {name:'InvoiceClose',version:'1',chainId,verifyingContract};
}

function quoteData(deal,now){
  const message=termsOnly(deal.terms);
  if(typeof now!=='bigint'||now<0n||message.deadline<=now)throw Error('Quote expired or invalid timestamp');
  if(message.amountIn===0n||message.advance===0n||message.recipient===v.zeroAddress)throw Error('Empty quote');
  return {domain:domain(deal),primaryType:'Quote',message,types:{Quote:[
    {name:'amountIn',type:'uint256'},{name:'advance',type:'uint64'},{name:'recipient',type:'address'},
    {name:'deadline',type:'uint64'},{name:'nonce',type:'uint256'}
  ]}};
}

function acceptanceData(deal){
  const {quoteDigest:quote,invoiceTag}=deal;
  if(!v.isHash(quote)||typeof invoiceTag!=='bigint'||invoiceTag<0n||invoiceTag>=1n<<256n)throw Error('Invalid acceptance');
  return {domain:domain(deal),primaryType:'Accept',message:{quote,invoiceTag},types:{Accept:[
    {name:'quote',type:'bytes32'},{name:'invoiceTag',type:'uint256'}
  ]}};
}

async function verifySignature(data,signature,expected){
  const {r,s,v:recovery}=signature;
  if(![27,28].includes(recovery)||!v.isHash(r)||!v.isHash(s)||BigInt(s)>HALF_ORDER||
    BigInt(r)===0n||BigInt(s)===0n)throw Error('Invalid canonical signature');
  const address=v.getAddress(expected), hash=v.hashTypedData(data);
  const recovered=await v.recoverAddress({hash,signature:{r,s,v:BigInt(recovery)}});
  if(address===v.zeroAddress||!v.isAddressEqual(recovered,address))throw Error('Unexpected signer');
  return hash;
}

module.exports={quoteData,acceptanceData,verifySignature};
