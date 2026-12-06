const {readFileSync,mkdirSync,writeFileSync}=require('node:fs');
const {join,dirname,isAbsolute}=require('node:path');
const {createHash}=require('node:crypto');

const files={
  'invoice.wasm':['invoice_js/invoice.wasm','aec6a38565edec6186418c69fd0e3d6ab9fa9f5841becbf8cab54748e5b70065'],
  'invoice.zkey':['invoice.zkey','e66d466872447bd4c74a024904f1af5bab229aa3051d68d52314ef7eb54d55f1'],
  'verification.json':['verification.json','83210fe10ce759c6704006eb339c3765016a07844d9bf0b7e737974aec2d6a16'],
  'snarkjs.min.js':[null,'3f61bbd9ac0a10173902eaef65b510fa4e9a2c057f759c7f18a6d0446b20fd06']
};
const sha256=data=>createHash('sha256').update(data).digest('hex');

function readProofAssets({dir,expectedVerifierPath}){
  let assets;
  try{
    if(!isAbsolute(dir)||sha256(readFileSync(expectedVerifierPath))!==
      'a9de6ef631960fa67176ae87595b1e87358c30ed7ab04714857531dcf35db242')throw Error();
    assets=Object.entries(files).map(([name,[src,digest]])=>{
      const path=src?join(dir,src):join(dirname(require.resolve('snarkjs')),'snarkjs.min.js');
      const bytes=readFileSync(path);
      if(sha256(bytes)!==digest)throw Error();
      return {name,bytes,digest};
    });
  }catch{throw Error('Reference proof assets did not match the pinned Sepolia verifier bundle');}
  const manifest={wasm:'invoice.wasm',zkey:'invoice.zkey',verificationKey:'verification.json',
    sha256:Object.fromEntries(assets.map(({name,digest})=>[name,digest]))};
  return {assets,manifest};
}

function prepareProofAssets({dir,dest,expectedVerifierPath}){
  const {assets,manifest}=readProofAssets({dir,expectedVerifierPath});
  mkdirSync(dest,{recursive:true});
  for(const {name,bytes} of assets)writeFileSync(join(dest,name),bytes);
  writeFileSync(join(dest,'manifest.json'),JSON.stringify(manifest)+'\n');
  return manifest;
}

module.exports={prepareProofAssets,readProofAssets};
