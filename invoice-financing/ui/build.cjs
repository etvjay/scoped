const {readFileSync,writeFileSync,mkdirSync,copyFileSync}=require('node:fs');
const {join,resolve}=require('node:path');

const {shell,home,demo,pill}=require('./views.cjs');

const root=resolve(__dirname,'../..');
const receipt=readFileSync(join(root,'evidence/public-invoice-reference-receipt.html'),'utf8');
const main=receipt.match(/<main>([\s\S]+)<\/main>/)?.[1];
const hashes=[...receipt.matchAll(/<code>(0x[0-9a-f]{64})<\/code>/g)].map(m=>m[1]);
const events=[...receipt.matchAll(/<li><strong>(.*?)<\/strong>(.*?)\n([\s\S]*?)<\/li>/g)];
if(!main||hashes.length!==2||events.length!==3)throw Error('Historical receipt is incomplete');
const advance=events[2][1].match(/ · (\d+(?:\.\d+)?) USDC$/)?.[1];
if(!advance)throw Error('Historical advance is missing');
let eventIndex=0;
const receiptBody=main.replace('<p>Ethereum Sepolia','<p class="eyebrow tag">Ethereum Sepolia')
  .replace(/<li>/g,()=>`<li id="event-${++eventIndex}">${[pill('info','Changed'),pill('warning','Denied'),pill('ok','Paid')][eventIndex-1]} `);
const data=`window.replayEvidence=${JSON.stringify(events.map(e=>({title:e[1],body:e[2]+e[3]}))).replaceAll('<','\\u003c')};\n`;
const dest=resolve(process.argv[2]??join(__dirname,'dist'));
mkdirSync(dest,{recursive:true});
for(const [file,title,body,script] of [
  ['index.html','Home',home(advance),''],
  ['demo.html','Guided demo',demo(advance,hashes),'<script src="replay-data.js" defer></script><script src="demo.js" defer></script>'],
  ['receipt.html','Historical receipt',`<div class="wrap"><article class="box receipt">${receiptBody}</article></div>`,'']
])writeFileSync(join(dest,file),shell(file,title,body,script));
writeFileSync(join(dest,'replay-data.js'),data);
mkdirSync(join(dest,'vendor'),{recursive:true});
for(const asset of ['styles.css','site.css','theme.js','site.js','demo.js','favicon.svg','vendor/Geist.woff2','vendor/GeistMono.woff2','vendor/Geist-LICENSE.txt'])copyFileSync(join(__dirname,asset),join(dest,asset));
