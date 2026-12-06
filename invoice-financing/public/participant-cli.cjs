const {readFileSync,writeFileSync}=require('node:fs');
const {formatUnits,getAddress,hashTypedData}=require('viem');
const {proveCredential}=require('./credential.cjs');
const {quoteData}=require('./signing.cjs');
const {USDC}=require('./settlement-plan.cjs');

const write=(path,text)=>writeFileSync(path,text,{mode:0o600,flag:'wx'});
const read=path=>JSON.parse(readFileSync(path,'utf8')).result;
const integer=value=>{
  if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,77})$/.test(value))throw Error('Expected unsigned decimal string');
  return BigInt(value);
};

async function main([command,file,arg,output,...extra]){
  if(!file||!arg||extra.length||!(command==='print'&&!output||command==='prove'&&output))throw Error('Invalid command');
  const c=read(file).credential;
  const {invoiceId,business,face}=Object.fromEntries(['invoiceId','business','face'].map(key=>[key,integer(c[key])]));
  const asset=getAddress(c.asset);
  if(asset!==USDC||face===0n||face>=1n<<64n)throw Error('Invalid synthetic invoice');
  if(command==='print'){
    write(arg,`Synthetic invoice review (Sepolia only)\n\nInvoice ID: ${invoiceId}\nExporter binding: ${business}\n`+
      `Face value: ${formatUnits(face,6)} test USDC\nPayout asset: ${asset}\n\n`+
      'Private exporter copy. No real payment is due. This does not authenticate a document or establish a legal assignment.\n');
    return;
  }
  const {typed,quoteDigest}=read(arg);
  const t=typed.message;
  const terms={recipient:getAddress(t.recipient),advance:integer(t.advance),amountIn:integer(t.amountIn),
    deadline:integer(t.deadline),nonce:integer(t.nonce)};
  const quote=quoteData({terms,chainId:typed.domain.chainId,settlement:typed.domain.verifyingContract},0n);
  if(hashTypedData(quote)!==quoteDigest)throw Error('Quote digest mismatch');
  const privateFields=Object.fromEntries(['issuerX','issuerY','rX','rY','s'].map(key=>[key,integer(c[key])]));
  const credential={asset,invoiceId,business,face,...privateFields};
  const proof=await proveCredential({dir:process.env.INVOICE_PROOF_DIR??'',credential,
    deal:{asset,business,issuerX:credential.issuerX,issuerY:credential.issuerY,advance:terms.advance,quoteDigest}});
  write(output,JSON.stringify(proof,(_,x)=>typeof x==='bigint'?String(x):x)+'\n');
}

if(require.main===module)main(process.argv.slice(2)).catch(()=>{
  console.error('Invoice review or proving failed. Check the inputs, proof directory, and that the output file does not exist.');
  process.exitCode=1;
});
