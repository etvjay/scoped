const {spawn}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {randomBytes,randomInt}=require('node:crypto');
const {generatePrivateKey,privateKeyToAccount}=require('viem/accounts');
const {onboardingData}=require('./onboarding.cjs');
const {once}=require('node:events');

async function main(){
  const {SEPOLIA_RPC_URL,INVOICE_REGISTRAR_ADDRESS}=process.env;
  if(!SEPOLIA_RPC_URL||!INVOICE_REGISTRAR_ADDRESS)throw Error('Expected Sepolia RPC and registrar address');
  const dir=mkdtempSync(join(tmpdir(),'invoice-participant-live-'));
  const port=randomInt(29000,43000);
  const child=spawn(process.execPath,[join(__dirname,'participant-server.cjs')],{stdio:['ignore','pipe','inherit'],
    env:{SEPOLIA_RPC_URL,INVOICE_REGISTRAR_ADDRESS,INVOICE_PARTICIPANT_PORT:String(port),
      INVOICE_ONBOARDING_DB:join(dir,'onboarding.sqlite'),INVOICE_PAIR_DB:join(dir,'pairs.sqlite'),
      INVOICE_DEAL_DB:join(dir,'deals.sqlite'),INVOICE_DEMO_ISSUER_KEY:randomBytes(32).toString('hex')}});
  const stopped=once(child,'exit');
  try{
    const result=await Promise.race([once(child.stdout,'data'),stopped]);
    if(!String(result[0]).startsWith('Unsigned participant API'))throw Error('Participant startup failed');
    const [exporter,lenderOwner,lenderAgent,broadcaster,recovery]=Array.from({length:5},()=>privateKeyToAccount(generatePrivateKey()));
    const request={exporter:exporter.address,label:'probe-'+randomBytes(6).toString('hex'),
      nonce:'0x'+randomBytes(32).toString('hex'),deadline:BigInt(Math.floor(Date.now()/1000))+300n};
    const signature=await exporter.signTypedData(onboardingData(request));
    const response=await fetch('http://127.0.0.1:'+port+'/participant/pair',{method:'POST',signal:AbortSignal.timeout(25000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'byo',lenderOwner:lenderOwner.address,
        lenderAgent:lenderAgent.address,broadcaster:broadcaster.address,recovery:recovery.address,
        authorization:{request:{...request,deadline:String(request.deadline)},signature}})});
    const {result:pair}=await response.json();
    console.log(JSON.stringify({utc:new Date().toISOString(),network:'Sepolia',http:response.status,state:pair?.state,writes:0}));
    if(response.status!==200||pair?.state!=='onboarding_required')throw Error('Expected unregistered fresh exporter');
  }finally{
    child.kill();
    await stopped;
    rmSync(dir,{recursive:true,force:true});
  }
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
