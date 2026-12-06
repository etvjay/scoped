const {createServer}=require('node:http');
const {createHash,timingSafeEqual}=require('node:crypto');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const {getAddress,isAddress,isHash,zeroAddress}=require('viem');
const {createSepoliaReader}=require('./chain.cjs');
const {ROOT}=require('./namespace.cjs');
const {openOnboardingStore,createOnboardingWorkflow}=require('./onboarding.cjs');
const {createApprovedRegistrar}=require('./registrar-worker.cjs');
const {participantAction,openParticipantHandler}=require('./participant-server.cjs');
const {readProofAssets}=require('../ui/prepare-proof-assets.cjs');
const {liveWorkspace}=require('../ui/views.cjs');
const {readReplay}=require('../ui/replay.cjs');

const fields=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));

const assets=new Map([['/',['index.html','text/html']],['/style.css',['style.css','text/css']],
  ...Object.entries({'styles.css':'text/css','site.css':'text/css','theme.js':'text/javascript',
    'site.js':'text/javascript','demo.js':'text/javascript','favicon.svg':'image/svg+xml','vendor/Geist.woff2':'font/woff2',
    'vendor/GeistMono.woff2':'font/woff2'}).map(([name,type])=>['/'+name,['../../ui/'+name,type]]),
  ...['app','wallet','onboarding','submission','participant'].map(name=>[`/${name}.mjs`,[`${name}.mjs`,'text/javascript']])]);
const digest=value=>createHash('sha256').update(value).digest();
function createOnboardingServer(workflow,{serveWeb=false,participant,proofDir,hosting,sandboxConfigured}={}){
  const replay=serveWeb&&readReplay();
  let proxyDigest,requestsPerMinute,clock,windowStart,requests=0;
  if(hosting){
    const {origin,token}=hosting;
    const url=new URL(origin);
    if(!serveWeb||url.protocol!=='https:'||url.origin!==origin||
      typeof token!=='string'||!/^[a-zA-Z0-9_-]{32,128}$/.test(token))throw Error('Invalid hosted workspace configuration');
    proxyDigest=digest(token);
    requestsPerMinute=hosting.requestsPerMinute??60;
    clock=hosting.now??Date.now;
    if(!Number.isInteger(requestsPerMinute)||requestsPerMinute<1||requestsPerMinute>600){
      throw Error('Invalid hosted request limit');
    }
  }
  const proofAssets=new Map();
  if(serveWeb&&proofDir){
    const {assets,manifest}=readProofAssets({dir:proofDir,
      expectedVerifierPath:join(__dirname,'../test/generated/Groth16Verifier.sol')});
    for(const {name,bytes} of assets)proofAssets.set('/proof/'+name,bytes);
    proofAssets.set('/proof/manifest.json',JSON.stringify(manifest));
  }
  return createServer({requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
    function send(status,payload,headers={}){
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});
      res.end(JSON.stringify(payload,(_,x)=>typeof x==='bigint'?String(x):x));
    }
    if(hosting){
      const token=req.headers['x-scoped-proxy-token'];
      if(typeof token!=='string'||!timingSafeEqual(digest(token),proxyDigest)||
        (req.method==='POST'&&req.headers.origin!==hosting.origin)){
        return send(403,{error:'Expected the hosted workspace proxy'});
      }
      if(req.method==='POST'){
        const now=clock();
        if(windowStart===undefined||now-windowStart>=60000){windowStart=now;requests=0;}
        if(requests>=requestsPerMinute)return send(429,{error:'Workspace busy. Retry shortly.'},
          {'Retry-After':String(Math.max(1,Math.ceil((windowStart+60000-now)/1000)))});
        requests++;
      }
    }else if(serveWeb){
      const host=req.headers.host;
      const port=req.socket.localPort;
      const suffix=port===80?'':':'+port;
      if(!['127.0.0.1'+suffix,'localhost'+suffix].includes(host)||
        (req.method==='POST'&&req.headers.origin!==undefined&&req.headers.origin!=='http://'+host)){
        return send(403,{error:'Expected the loopback workspace origin'});
      }
    }
    if(serveWeb&&req.method==='GET'&&req.url==='/replay-data.js'){
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(replay.data);
    }
    const worker=req.url==='/proof-worker.js'&&proofAssets.size;
    const proofAsset=req.method==='GET'&&proofAssets.get(req.url);
    if(proofAsset){
      const type=req.url.endsWith('.js')?'text/javascript':req.url.endsWith('.json')?'application/json':
        req.url.endsWith('.wasm')?'application/wasm':'application/octet-stream';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(proofAsset);
    }
    const asset=serveWeb&&req.method==='GET'&&(worker?['../../ui/proof-worker.js','text/javascript']:assets.get(req.url));
    if(asset){
      const [name,type]=asset;
      try{
        const bytes=await readFile(join(__dirname,'web',name));
        const page=req.url==='/';
        const content=page?liveWorkspace(bytes.toString('utf8'),{hosted:!!hosting,replay,sandboxConfigured}):bytes;
        res.writeHead(200,{'Content-Type':type+(type.startsWith('font/')?'':'; charset=utf-8'),'Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
          'Content-Security-Policy':"default-src 'none'; script-src 'self'"+
            (worker?" 'wasm-unsafe-eval'; worker-src blob:":proofAssets.size?"; worker-src 'self'":"")+
            "; style-src 'self'; connect-src 'self'"+(page?"; font-src 'self'; img-src 'self'":"")+
            "; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
        return res.end(content);
      }catch{return send(503,{error:'Browser preview unavailable'});}
    }
    if(participant&&participantAction(req))return participant(req,res);
    const receipt=req.url==='/onboarding/receipt';
    if(req.method!=='POST'||(!receipt&&req.url!=='/onboarding/next'))return send(404,{error:'Not found'});
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'Expected JSON'});
    let body;
    try{
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>4096)return send(413,{error:'Request too large'});
        chunks.push(chunk);
      }
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{return send(400,{error:'Invalid onboarding input'});}
    const request=body?.request;
    if(!fields(body,receipt?['request','signature','previewId','hash']:['request','signature'])||
      !fields(request,['exporter','label','nonce','deadline'])||
      typeof request.exporter!=='string'||!isAddress(request.exporter)||getAddress(request.exporter)===zeroAddress||
      typeof request.label!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(request.label)||
      typeof request.nonce!=='string'||!isHash(request.nonce)||
      typeof request.deadline!=='string'||!/^[1-9][0-9]{0,19}$/.test(request.deadline)||
      BigInt(request.deadline)>=1n<<64n||typeof body.signature!=='string'||!/^0x[\da-fA-F]{130}$/.test(body.signature)||
      (receipt&&(!Number.isSafeInteger(body.previewId)||body.previewId<1||typeof body.hash!=='string'||!isHash(body.hash)))){
      return send(400,{error:'Invalid onboarding input'});
    }
    try{
      const input={...body,request:{...request,deadline:BigInt(request.deadline)}};
      return send(200,{result:await workflow[receipt?'record':'next'](input)});
    }catch(error){
      const message=error.message;
      if(message==='Invalid onboarding request')return send(400,{error:message});
      if(message==='Unexpected onboarding signer'||message==='Onboarding signature expired or outside its validity window'||
        error.name==='InvalidSignatureError')return send(403,{error:'Invalid or expired wallet authorization'});
      if(['Exporter wallet or label already claimed','No matching reviewed onboarding step','Resume with the original hash',
        'Exporter label occupied','Exporter label occupied by different bindings'].includes(message))return send(409,{error:message});
      return send(503,{error:'Onboarding state unavailable'});
    }
  });
}

async function main(){
  const {SEPOLIA_RPC_URL,INVOICE_ONBOARDING_DB,INVOICE_REGISTRAR_ADDRESS,INVOICE_EXPORTER_EXPIRY,
    INVOICE_ONBOARDING_PORT='8788',INVOICE_REGISTRAR_KEY,INVOICE_REGISTRAR_APPROVED_DIGESTS}=process.env;
  const hosted=process.env.SCOPED_HOSTED_WORKSPACE==='1';
  const hosting=hosted?{origin:process.env.SCOPED_APP_ORIGIN,token:process.env.SCOPED_PROXY_TOKEN}:undefined;
  const bind=hosted?(process.env.SCOPED_WORKSPACE_BIND??'0.0.0.0'):'127.0.0.1';
  const port=Number((hosted&&process.env.PORT)||INVOICE_ONBOARDING_PORT),expiresAt=Number(INVOICE_EXPORTER_EXPIRY);
  if(!SEPOLIA_RPC_URL||new URL(SEPOLIA_RPC_URL).protocol!=='https:'||!INVOICE_ONBOARDING_DB||
    !isAddress(INVOICE_REGISTRAR_ADDRESS??'')||
    [ROOT.owner,zeroAddress].includes(getAddress(INVOICE_REGISTRAR_ADDRESS))||
    !Number.isSafeInteger(expiresAt)||expiresAt<=Math.floor(Date.now()/1000)||
    !Number.isInteger(port)||port<1||port>65535||
    !['0.0.0.0','127.0.0.1'].includes(bind))throw Error('Invalid onboarding configuration');
  const client=createSepoliaReader(SEPOLIA_RPC_URL);
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const store=openOnboardingStore(INVOICE_ONBOARDING_DB);
  const serveWeb=process.env.INVOICE_ONBOARDING_WEB==='1';
  let executeRegistrar,participant;
  try{
    if(INVOICE_REGISTRAR_KEY!==undefined||INVOICE_REGISTRAR_APPROVED_DIGESTS!==undefined){
      executeRegistrar=createApprovedRegistrar({client,store,key:INVOICE_REGISTRAR_KEY,
        registrar:INVOICE_REGISTRAR_ADDRESS,approved:INVOICE_REGISTRAR_APPROVED_DIGESTS?.split(',')});
    }
    if(process.env.INVOICE_ONBOARDING_PARTICIPANT==='1'){
      if(!serveWeb)throw Error('Participant browser API requires the web preview');
      participant=await openParticipantHandler({client,onboarding:store,registrar:INVOICE_REGISTRAR_ADDRESS});
    }
  }catch(error){store.close();throw error;}
  const server=createOnboardingServer(createOnboardingWorkflow({client,store,expiresAt,
    registrar:INVOICE_REGISTRAR_ADDRESS,executeRegistrar,
    limits:{maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:200000000000000n}}),
    {serveWeb,participant:participant?.handler,proofDir:process.env.INVOICE_UI_PROOF_DIR,
      hosting,sandboxConfigured:participant?.sandboxConfigured??false});
  const close=()=>{participant?.close();store.close();};
  server.once('close',close);
  server.once('error',()=>{close();console.error('Unable to listen on the onboarding port');process.exitCode=1;});
  server.listen(port,bind,()=>console.log(`${executeRegistrar?'Approval-gated':'Unsigned'} exporter onboarding listening on ${bind}:${port}`));
}

if(require.main===module)main().catch(()=>{
  console.error('Unable to start exporter onboarding; check Sepolia RPC and local configuration');
  process.exitCode=1;
});
module.exports={createOnboardingServer};
