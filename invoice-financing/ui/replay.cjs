const {readFileSync}=require('node:fs');
const {join}=require('node:path');

function readReplay(){
  const receipt=readFileSync(join(__dirname,'../../evidence/public-invoice-reference-receipt.html'),'utf8');
  const main=receipt.match(/<main>([\s\S]+)<\/main>/)?.[1];
  const hashes=[...receipt.matchAll(/<code>(0x[0-9a-f]{64})<\/code>/g)].map(m=>m[1]);
  const events=[...receipt.matchAll(/<li><strong>(.*?)<\/strong>(.*?)\n([\s\S]*?)<\/li>/g)];
  if(!main||hashes.length!==2||events.length!==3)throw Error('Historical receipt is incomplete');
  const advance=events[2][1].match(/ · (\d+(?:\.\d+)?) USDC$/)?.[1];
  if(!advance)throw Error('Historical advance is missing');
  const data=`window.replayEvidence=${JSON.stringify(events.map(e=>({title:e[1],body:e[2]+e[3]}))).replaceAll('<','\\u003c')};\n`;
  return {main,hashes,advance,data};
}
module.exports={readReplay};
