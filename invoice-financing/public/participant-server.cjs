const {createServer}=require('node:http');
const v=require('viem');
const {agentContext}=require('./deal.cjs');
const {createDemoIssuer}=require('./credential.cjs');
const {createSepoliaReader}=require('./chain.cjs');
const {ROOT}=require('./namespace.cjs');
const {openOnboardingStore}=require('./onboarding.cjs');
const {openPairingStore,createPairingWorkflow}=require('./pairing-workflow.cjs');
const {createPairingLookup}=require('./pairing.cjs');
const {openDealStore}=require('./deal-store.cjs');
const {createDealIntake}=require('./deal-intake.cjs');
const {previewAppointment}=require('./discovery-plan.cjs');
const {agentApi}=require('./agent-api.cjs');
const {sepoliaReaders,readOpen}=require('./sepolia-agent-reader.cjs');
const {openCloseJournal}=require('./close-journal.cjs');
const {reconcileClose}=require('./close-worker.cjs');
const {createVerifiedParticipantFunding}=require('./participant-backend.cjs');
const {planParticipantFunding}=require('./participant-funding.cjs');
const {openBudget}=require('./funding.cjs');

const roles=['lenderOwner','lenderAgent','broadcaster','recovery'];
const fields=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));
const requireInput=ok=>{if(!ok)throw Error('Invalid participant input');};
const string=(x,pattern)=>typeof x==='string'&&pattern.test(x);
const address=x=>{requireInput(typeof x==='string'&&v.isAddress(x));return v.getAddress(x);};
const hash=x=>{requireInput(typeof x==='string'&&v.isHash(x));return x.toLowerCase();};
const dealIdFormat=/^[a-zA-Z0-9_-]{1,128}$/;
const uint=(x,bits=256)=>{
  requireInput(string(x,/^(0|[1-9][0-9]{0,77})$/));
  const n=BigInt(x);
  requireInput(n<1n<<BigInt(bits));
  return n;
};
const tuple=(x,n,f)=>{requireInput(Array.isArray(x)&&x.length===n);return x.map(y=>f(y));};
const json=value=>JSON.stringify(value,(_,x)=>typeof x==='bigint'?String(x):x);

function parse(body,path){
  const auth=body?.authorization;
  requireInput(fields(auth,['request','signature'])&&fields(auth.request,['exporter','label','nonce','deadline'])&&
    string(auth.signature,/^0x[0-9a-fA-F]{130}$/)&&
    string(auth.request.label,/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/));
  const authorization={request:{exporter:address(auth.request.exporter),label:auth.request.label,
    nonce:hash(auth.request.nonce),deadline:uint(auth.request.deadline,64)},signature:auth.signature};
  const input={authorization};
  if(path==='close-preview'||path==='close-result'||path==='funding'){
    requireInput(fields(body,['authorization','dealId'])&&string(body.dealId,dealIdFormat));
    return {...input,dealId:body.dealId};
  }
  if(path==='appointment'){
    requireInput(fields(body,['authorization','agentName'])&&typeof body.agentName==='string'&&body.agentName.length<=253);
    return {...input,agentName:body.agentName};
  }
  if(['pair','settlement','mint'].includes(path)){
    requireInput(['byo','sandbox'].includes(body.mode)&&fields(body,['authorization','mode',
      ...(body.mode==='byo'?roles:[]),...(path!=='pair'?['hash']:[])]));
    return {...input,mode:body.mode,...Object.fromEntries(roles.filter(k=>Object.hasOwn(body,k)).map(k=>[k,address(body[k])])),
      ...(path!=='pair'&&{hash:hash(body.hash)})};
  }
  input.pairingId=hash(body.pairingId);
  if(path==='issue'){
    requireInput(fields(body,['authorization','pairingId','face']));
    return {...input,face:uint(body.face,64)};
  }
  requireInput(fields(body,['authorization','pairingId','terms',...(path==='attach'?['dealId','lenderSignature','proof']:[])])&&
    fields(body.terms,['recipient','advance','amountIn','deadline','nonce']));
  const t=body.terms;
  input.terms={recipient:address(t.recipient),advance:uint(t.advance,64),amountIn:uint(t.amountIn),
    deadline:uint(t.deadline,64),nonce:uint(t.nonce)};
  if(path==='attach'){
    const {lenderSignature:s,proof:p,dealId}=body;
    requireInput(string(dealId,dealIdFormat)&&fields(s,['v','r','s'])&&[27,28].includes(s.v)&&
      fields(p,['a','b','c','signals']));
    Object.assign(input,{dealId,lenderSignature:{v:s.v,r:hash(s.r),s:hash(s.s)},
      proof:{a:tuple(p.a,2,uint),b:tuple(p.b,2,row=>tuple(row,2,uint)),c:tuple(p.c,2,uint),signals:tuple(p.signals,9,uint)}});
  }
  return input;
}

function participantAction(req){
  return req.method==='POST'?req.url?.match(/^\/participant\/(pair|settlement|mint|appointment|issue|quote|attach|close-preview|close-result|funding)$/)?.[1]:undefined;
}

function createParticipantHandler({client,onboarding,pairs,issuer,registrar,artifact,deals,limits,sandbox,lookupPairing,simulationClient,
  budget,sandboxCap,closeViews={}}){
  const lookup=lookupPairing??createPairingLookup({client,registrar,artifact,getRecord:id=>pairs.getRecord(id)});
  // The claim is constructed here after wallet recovery. Never accept a claim supplied by the caller.
  const pairing=createPairingWorkflow({client,store:pairs,artifact,issuer:issuer.publicKey,registrar,
    authenticate:claim=>claim,limits,sandbox,simulationClient});
  const intake=createDealIntake({client,authenticate:claim=>claim.exporter,issuer,store:deals,lookupPairing:lookup});
  const verifiedFunding=closeViews.verifiedFunding??createVerifiedParticipantFunding({client,lookupPairing:lookup,budget});
  async function closeView(path,{authorization:{exporter,label},dealId}){
    const deal=await deals.get(dealId);
    if(!deal||deal.id!==dealId||deal.exporterName!==label+'.'+ROOT.name||
      !v.isAddressEqual(deal.terms.recipient,exporter))throw Error('No verified deal for exporter');
    if(path==='funding')return planParticipantFunding({client,deal,lookupPairing:lookup,limits,budget,sandboxCap,verifiedFunding});
    if(path==='close-result'&&!closeViews.readResult)return {state:'unavailable'};
    const invoke=agentApi({loadDeal:()=>deal,getHead:()=>client.getBlock(),
      readersFor:closeViews.readersFor??(item=>sepoliaReaders(client,{exporterName:item.exporterName,settlement:item.config.settlement})),
      readResult:closeViews.readResult,
      async assertPreviewOpen(item,blockNumber){
        if(!await readOpen(client,item,blockNumber))throw Error('Deal already consumed');
      }});
    if(path==='close-result')return invoke('get_execution_result',{dealId});
    const preview=await invoke('preview_close',{dealId});
    const funded=await verifiedFunding({deal,blockNumber:preview.blockNumber});
    return {...preview,funding:funded===true?'ready':'not_ready'};
  }
  return async(req,res)=>{
    function send(status,payload){
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(json(payload));
    }
    const path=participantAction(req);
    if(!path)return send(404,{error:'Not found'});
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'Expected JSON'});
    let input;
    try{
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>8192)return send(413,{error:'Request too large'});
        chunks.push(chunk);
      }
      input=parse(JSON.parse(Buffer.concat(chunks).toString('utf8')),path);
    }catch{return send(400,{error:'Invalid participant input'});}
    try{
      const {request,signature}=input.authorization;
      input.authorization=await onboarding.claim(request,signature);
    }catch{return send(403,{error:'Invalid or expired wallet authorization'});}
    try{
      let result;
      switch(path){
        case 'pair':result=await pairing.next(input);break;
        case 'settlement':result=await pairing.record(input);break;
        case 'mint':result=await pairing.recordMint(input);break;
        case 'appointment':result=await previewAppointment(client,{exporter:input.authorization.exporter,
          exporterLabel:input.authorization.label,agentName:input.agentName},{registrar,limits});break;
        case 'issue':result={credential:await intake.issue(input)};break;
        case 'quote':result=await intake.quote(input);break;
        case 'attach':result=agentContext(await intake.attach(input));break;
        case 'close-preview':
        case 'funding':
        case 'close-result':result=await closeView(path,input);break;
      }
      return send(200,{result});
    }catch(error){
      if(['No verified pairing for exporter','No verified deal for exporter'].includes(error.message))return send(403,{error:error.message});
      if(['Sandbox pairing is disabled','authority_changed','Deal already consumed','Quote expired'].includes(error.message)){
        return send(409,{error:error.message});
      }
      return send(422,{error:'Participant action could not be verified'});
    }
  };
}

function createParticipantServer(options){
  return createServer({requestTimeout:20000,headersTimeout:10000},createParticipantHandler(options));
}

async function openParticipantHandler({client,onboarding,registrar,env=process.env}){
  const {INVOICE_PAIR_DB,INVOICE_DEAL_DB,INVOICE_DEMO_ISSUER_KEY,INVOICE_CLOSE_DB}=env;
  const simUrl=env.SEPOLIA_SIM_RPC_URL;
  if(simUrl&&new URL(simUrl).protocol!=='https:')throw Error('Expected HTTPS simulation RPC');
  const simulationClient=simUrl?createSepoliaReader(simUrl):undefined;
  if(!string(INVOICE_DEMO_ISSUER_KEY,/^[0-9a-fA-F]{64}$/))throw Error('Invalid demo issuer configuration');
  const artifact=require('../../out/TenantClose.sol/TenantClose.json');
  const issuer=await createDemoIssuer(Buffer.from(INVOICE_DEMO_ISSUER_KEY,'hex'));
  const resources=[];
  const close=()=>{for(const resource of resources.splice(0))resource.close();};
  try{
    const pairs=openPairingStore(INVOICE_PAIR_DB);resources.push(pairs);
    const deals=openDealStore(INVOICE_DEAL_DB);resources.push(deals);
    let sandbox,budget,sandboxCap;
    if(env.INVOICE_SANDBOX_ROLES!==undefined){
      sandbox=JSON.parse(env.INVOICE_SANDBOX_ROLES);
      if(!fields(sandbox,roles)||!roles.every(key=>address(sandbox[key])!==v.zeroAddress)||
        new Set(roles.map(key=>address(sandbox[key]))).size!==roles.length){
        throw Error('Invalid fixed sandbox roles');
      }
      sandboxCap=uint(env.INVOICE_SANDBOX_CAP);
      budget=openBudget({file:env.INVOICE_SANDBOX_BUDGET_DB,cap:sandboxCap,
        treasury:env.INVOICE_SANDBOX_TREASURY,cooldownSeconds:Number(env.INVOICE_SANDBOX_COOLDOWN)});
      resources.push(budget);
    }
    let closeViews;
    if(INVOICE_CLOSE_DB!==undefined){
      const journal=openCloseJournal(INVOICE_CLOSE_DB);resources.push(journal);
      closeViews={readResult:deal=>reconcileClose({client,journal,deal})};
    }
    return {close,sandboxConfigured:!!budget,handler:createParticipantHandler({client,onboarding,pairs,issuer,registrar,artifact,deals,sandbox,budget,sandboxCap,simulationClient,
      limits:{maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:10000000000000000n},closeViews})};
  }catch(error){close();throw error;}
}

async function main(){
  const {SEPOLIA_RPC_URL,INVOICE_ONBOARDING_DB,
    INVOICE_REGISTRAR_ADDRESS,INVOICE_PARTICIPANT_PORT='8789'}=process.env;
  const port=Number(INVOICE_PARTICIPANT_PORT);
  if(!SEPOLIA_RPC_URL||new URL(SEPOLIA_RPC_URL).protocol!=='https:'||
    !v.isAddress(INVOICE_REGISTRAR_ADDRESS??'')||
    [ROOT.owner,v.zeroAddress].includes(v.getAddress(INVOICE_REGISTRAR_ADDRESS))||
    !Number.isInteger(port)||port<1||port>65535)throw Error('Invalid participant configuration');
  const client=createSepoliaReader(SEPOLIA_RPC_URL);
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const onboarding=openOnboardingStore(INVOICE_ONBOARDING_DB);
  try{
    const participant=await openParticipantHandler({client,onboarding,registrar:INVOICE_REGISTRAR_ADDRESS});
    const server=createServer({requestTimeout:20000,headersTimeout:10000},participant.handler);
    const close=()=>{participant.close();onboarding.close();};
    server.once('close',close);
    server.once('error',()=>{close();process.exitCode=1;});
    server.listen(port,'127.0.0.1',()=>console.log('Unsigned participant API listening on 127.0.0.1:'+port));
  }catch(error){onboarding.close();throw error;}
}

if(require.main===module)main().catch(()=>{
  console.error('Unable to start participant service; check the Sepolia RPC and local configuration');
  process.exitCode=1;
});
module.exports={createParticipantServer,participantAction,openParticipantHandler};
