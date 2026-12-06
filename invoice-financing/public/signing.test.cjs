const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {quoteData,acceptanceData,verifySignature}=require('./signing.cjs');
const key=label=>privateKeyToAccount(v.keccak256(v.toHex(label)));
const lender=key('test quote signer');
const agent=key('test delegate signer');
const settlement='0x0000000000000000000000000000000000000001';
const other='0x0000000000000000000000000000000000000002';
const quote={chainId:11155111,settlement,terms:{amountIn:100000000000000n,advance:1000000n,
  recipient:'0x0000000000000000000000000000000000000003',deadline:200n,nonce:1n}};

test('recover the quote owner only on the exact settlement and terms',async()=>{
  const data=quoteData(quote,100n);
  const sig=v.parseSignature(await lender.signTypedData(data));
  const split={r:sig.r,s:sig.s,v:Number(sig.v)};
  const hash=(types,args)=>v.keccak256(v.encodeAbiParameters(v.parseAbiParameters(types),args));
  const name=s=>v.keccak256(v.toHex(s));
  const domainHash=hash('bytes32,bytes32,bytes32,uint256,address',[
    name('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'),
    name('InvoiceClose'),name('1'),11155111n,settlement
  ]);
  const termsHash=hash('bytes32,uint256,uint64,address,uint64,uint256',[
    name('Quote(uint256 amountIn,uint64 advance,address recipient,uint64 deadline,uint256 nonce)'),
    100000000000000n,1000000n,'0x0000000000000000000000000000000000000003',200n,1n
  ]);
  assert.equal(await verifySignature(data,split,lender.address),v.keccak256(v.concatHex(['0x1901',domainHash,termsHash])));
  await assert.rejects(verifySignature(quoteData({...quote,settlement:other},100n),split,lender.address),/signer/);
  await assert.rejects(verifySignature(quoteData({...quote,terms:{...quote.terms,advance:999999n}},100n),split,lender.address),/signer/);
  assert.throws(()=>quoteData(quote,200n),/expired/);
  assert.throws(()=>quoteData({...quote,chainId:1},100n),/Sepolia/);
});

test('acceptance binds the invoice tag and reviewed quote while allowing a replacement to sign the same terms',async()=>{
  const quoteDigest=v.hashTypedData(quoteData(quote,100n));
  const data=acceptanceData({...quote,quoteDigest,invoiceTag:9n});
  const sig=v.parseSignature(await agent.signTypedData(data));
  const split={r:sig.r,s:sig.s,v:Number(sig.v)};
  assert.equal(v.isHash(await verifySignature(data,split,agent.address)),true);
  await assert.rejects(verifySignature(acceptanceData({...quote,quoteDigest,invoiceTag:10n}),split,agent.address),/signer/);
  const next=key('replacement test delegate');
  await assert.rejects(verifySignature(data,split,next.address),/signer/);
  const nextSig=v.parseSignature(await next.signTypedData(data));
  assert.equal(await verifySignature(data,{r:nextSig.r,s:nextSig.s,v:Number(nextSig.v)},next.address),v.hashTypedData(data));
});
