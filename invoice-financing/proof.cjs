const {join}=require('node:path');
const {groth16}=require('snarkjs');
const {buildEddsa}=require('circomlibjs');

async function fixture({invoiceId,face,business,asset,advance,quote,secret}) {
  const eddsa=await buildEddsa();
  const F=eddsa.babyJub.F;
  const pub=eddsa.prv2pub(secret);
  const signature=eddsa.signPoseidon(secret,eddsa.poseidon([invoiceId,business,asset,face]));
  const digest=BigInt(quote);
  return {invoiceId,face,business,asset,advance,quoteHi:digest>>128n,quoteLo:BigInt.asUintN(128,digest),
    issuerX:F.toObject(pub[0]),issuerY:F.toObject(pub[1]),
    rX:F.toObject(signature.R8[0]),rY:F.toObject(signature.R8[1]),s:signature.S};
}

async function prove(dir,input) {
  const {proof,publicSignals}=await groth16.fullProve(input,join(dir,'invoice_js/invoice.wasm'),
    join(dir,'invoice.zkey'),undefined,undefined,{singleThread:true});
  return {proof,publicSignals,solidity:{
    a:proof.pi_a.slice(0,2),
    b:proof.pi_b.slice(0,2).map(pair=>[pair[1],pair[0]]),
    c:proof.pi_c.slice(0,2),signals:publicSignals
  }};
}
module.exports={fixture,prove};

if (require.main===module) {
  const [mode,business,asset,advance,quote]=process.argv.slice(2);
  (async()=>{
    const secret=Buffer.alloc(32,12);
    const input=await fixture({invoiceId:1029384756n,face:200000000n,
      business:BigInt(business),asset:BigInt(asset),advance:BigInt(advance),quote,secret});
    const {parseAbiParameters,encodeAbiParameters}=require('viem');
    if (mode==='issuer') {
      console.log(encodeAbiParameters(parseAbiParameters('uint256,uint256'),[input.issuerX,input.issuerY]));
    } else if (mode==='proof') {
      const {solidity:p}=await prove(process.env.INVOICE_PROOF_DIR,input);
      console.log(encodeAbiParameters(parseAbiParameters('uint256[2],uint256[2][2],uint256[2],uint256[9]'),
        [p.a.map(BigInt),p.b.map(row=>row.map(BigInt)),p.c.map(BigInt),p.signals.map(BigInt)]));
    } else throw new Error('Unknown fixture command');
  })().catch(e=>{console.error(e.message);process.exitCode=1;});
}
