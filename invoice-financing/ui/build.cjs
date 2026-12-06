const {writeFileSync,mkdirSync,copyFileSync}=require('node:fs');
const {join,resolve}=require('node:path');

const {shell,home,demo,pill,workspace,quickstart,readOnlyWorkspace}=require('./views.cjs');

const {main,hashes,advance,data}=require('./replay.cjs').readReplay();
let eventIndex=0;
const receiptBody=main.replace('<p>Ethereum Sepolia','<p class="eyebrow tag">Ethereum Sepolia')
  .replace(/<li>/g,()=>`<li id="event-${++eventIndex}">${[pill('info','Changed'),pill('warning','Denied'),pill('ok','Paid')][eventIndex-1]} `);
const dest=resolve(process.argv[2]??join(__dirname,'dist'));
const readOnly=process.env.SCOPED_PUBLIC_READ_ONLY==='1';
if(!readOnly&&process.env.INVOICE_UI_PROOF_DIR){
  require('./prepare-proof-assets.cjs').prepareProofAssets({dir:process.env.INVOICE_UI_PROOF_DIR,
    dest:join(dest,'proof'),expectedVerifierPath:join(__dirname,'../test/generated/Groth16Verifier.sol')});
  copyFileSync(join(__dirname,'proof-worker.js'),join(dest,'proof-worker.js'));
}
mkdirSync(dest,{recursive:true});
for(const [file,title,body,script] of [
  ['index.html','Home',home(advance,readOnly),''],
  ['app.html','Sepolia workspace',workspace(),''],
  ['agent-quickstart.html','Agent quickstart',quickstart(),''],
  ['demo.html','Guided demo',demo(advance,hashes),'<script src="replay-data.js" defer></script><script src="demo.js" defer></script>'],
  ['receipt.html','Historical receipt',`<div class="wrap"><article class="box receipt">${receiptBody}</article></div>`,'']
])writeFileSync(join(dest,file),shell(file,title,body,script,'',{readOnly}));
if(readOnly)writeFileSync(join(dest,'workspace.html'),readOnlyWorkspace({advance,hashes}));
writeFileSync(join(dest,'replay-data.js'),data);
mkdirSync(join(dest,'vendor'),{recursive:true});
for(const asset of ['styles.css','site.css','theme.js','site.js','demo.js','favicon.svg','vendor/Geist.woff2','vendor/GeistMono.woff2','vendor/Geist-LICENSE.txt'])copyFileSync(join(__dirname,asset),join(dest,asset));
