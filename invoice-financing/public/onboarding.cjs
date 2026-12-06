const {DatabaseSync}=require('node:sqlite');
const {isAbsolute}=require('node:path');
const {serialize,deserialize}=require('node:v8');
const v=require('viem');
const {ROOT,planExporterNamespace,readExporterReceipt}=require('./namespace.cjs');
const {reviewWalletStep}=require('./wallet-provision.cjs');

function onboardingData({exporter,label,nonce,deadline}){
  const wallet=v.getAddress(exporter);
  if(wallet===v.zeroAddress||typeof label!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)||
    !v.isHash(nonce)||nonce===v.zeroHash||typeof deadline!=='bigint'||deadline<=0n||deadline>=1n<<64n){
    throw Error('Invalid onboarding request');
  }
  return {
    domain:{name:'Invoice Financing Exporter Onboarding',version:'1',chainId:11155111,verifyingContract:ROOT.registry},
    primaryType:'OnboardExporter',
    types:{OnboardExporter:[{name:'exporter',type:'address'},{name:'name',type:'string'},
      {name:'nonce',type:'bytes32'},{name:'deadline',type:'uint64'}]},
    message:{exporter:wallet,name:label+'.'+ROOT.name,nonce,deadline}
  };
}

function openOnboardingStore(file){
  if(!isAbsolute(file))throw Error('Expected absolute onboarding store path');
  const db=new DatabaseSync(file);
  try{db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS exporter_claims (
      label TEXT PRIMARY KEY, exporter TEXT UNIQUE NOT NULL, digest TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS exporter_steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT UNIQUE NOT NULL, step BLOB NOT NULL,
      hash TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS registrar_submissions (
      signer TEXT NOT NULL, nonce INTEGER NOT NULL, hash TEXT UNIQUE NOT NULL,
      PRIMARY KEY(signer,nonce)
    );
    CREATE TABLE IF NOT EXISTS exporter_completed_steps (
      id INTEGER PRIMARY KEY, label TEXT NOT NULL, step BLOB NOT NULL, hash TEXT UNIQUE NOT NULL
    );`);}
  catch(error){db.close();throw error;}
  const read=db.prepare('SELECT exporter,label,digest FROM exporter_claims WHERE label=?');
  const insert=db.prepare('INSERT OR IGNORE INTO exporter_claims(label,exporter,digest) VALUES(?,?,?)');
  const get=label=>{
    const row=read.get(label);
    return row?{exporter:row.exporter,label:row.label}:null;
  };
  async function claim(request,signature,now=BigInt(Math.floor(Date.now()/1000))){
    const data=onboardingData(request),{exporter,deadline}=data.message,{label}=request;
    if(typeof now!=='bigint'||now<0n||deadline<=now||deadline>now+900n)throw Error('Onboarding signature expired or outside its validity window');
    if(typeof signature!=='string'||!/^0x[a-fA-F0-9]{130}$/.test(signature)||
      !v.isAddressEqual(await v.recoverTypedDataAddress({...data,signature}),exporter)){
      throw Error('Unexpected onboarding signer');
    }
    const digest=v.hashTypedData(data);
    insert.run(label,exporter,digest);
    if(read.get(label)?.exporter!==exporter)throw Error('Exporter wallet or label already claimed');
    return {exporter,label};
  }
  const readStep=db.prepare('SELECT id,step,hash FROM exporter_steps WHERE label=?');
  const insertStep=db.prepare('INSERT INTO exporter_steps(label,step) VALUES(?,?) ON CONFLICT(label) DO NOTHING');
  const attachHash=db.prepare('UPDATE exporter_steps SET hash=? WHERE label=? AND id=? AND hash IS NULL');
  const removeStep=db.prepare('DELETE FROM exporter_steps WHERE label=? AND id=? AND hash=?');
  const archiveStep=db.prepare('INSERT OR IGNORE INTO exporter_completed_steps SELECT id,label,step,hash FROM exporter_steps WHERE label=? AND id=? AND hash=?');
  const selectCompleted=db.prepare('SELECT id,step,hash FROM exporter_completed_steps WHERE label=? AND id=?');
  function pending(label){
    const row=readStep.get(label);
    return row?{...row,step:deserialize(row.step)}:null;
  }
  function saveStep(label,step){
    insertStep.run(label,serialize(step));
    return pending(label);
  }
  function recordHash(label,id,hash){
    attachHash.run(hash,label,id);
    const row=pending(label);
    if(!row||row.id!==id||row.hash!==hash)throw Error('Resume with the original hash');
    return row;
  }
  function beginRegistrar(label,id,signer,nonce,hash){
    db.exec('BEGIN IMMEDIATE');
    try{
      const row=pending(label);
      if(!row||row.id!==id)throw Error('No matching reviewed onboarding step');
      if(row.hash){db.exec('COMMIT');return {started:false,hash:row.hash};}
      const inserted=db.prepare('INSERT OR IGNORE INTO registrar_submissions VALUES(?,?,?)').run(signer,nonce,hash);
      if(inserted.changes!==1)throw Error('Registrar nonce already journaled');
      recordHash(label,id,hash);
      db.exec('COMMIT');
      return {started:true,hash};
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  return {claim,get,pending,saveStep,recordHash,beginRegistrar,
    completed(label,id){
      const row=selectCompleted.get(label,id);
      return row?{...row,step:deserialize(row.step)}:null;
    },
    finishStep(label,id,hash){
      db.exec('BEGIN IMMEDIATE');
      try{
        const archived=archiveStep.run(label,id,hash).changes===1;
        if(archived)removeStep.run(label,id,hash);
        db.exec('COMMIT');
        return archived;
      }catch(error){db.exec('ROLLBACK');throw error;}
    },
    close:()=>db.close()};
}

// Store, clock, registrar and chain client are backend configuration, not request input.
function createOnboardingPlanner({client,store,registrar,now,expiresAt}){
  return async ({request,signature})=>{
    const {exporter,label}=await store.claim(request,signature,now?.());
    return planExporterNamespace(client,{registrar,exporter,exporterLabel:label,expiresAt});
  };
}

// Sending is disabled unless a trusted, exact-approval registrar worker is injected.
function createOnboardingWorkflow({client,store,registrar,now,expiresAt,limits,executeRegistrar,
  plan=input=>planExporterNamespace(client,input),
  review=step=>reviewWalletStep(client,{step,signer:step.from,limits}),
  recover=details=>readExporterReceipt(client,details)}){
  const authorize=async({request,signature})=>{
    const {exporter,label}=await store.claim(request,signature,now?.());
    return {registrar,exporter,exporterLabel:label,expiresAt};
  };
  async function reconcile(input,item){
    const result=await recover({input,step:item.step,hash:item.hash});
    if(result.status==='success')store.finishStep(input.exporterLabel,item.id,item.hash);
    return {state:result.status,hash:item.hash};
  }
  async function show(input,item){
    if(item.hash)return reconcile(input,item);
    if(item.step.stage==='register_exporter'&&executeRegistrar){
      return executeRegistrar({input,item});
    }
    return {state:'wallet_review',previewId:item.id,step:item.step};
  }
  return {
    async next(auth){
      const input=await authorize(auth);
      const label=input.exporterLabel,item=store.pending(label);
      if(item){
        const response=await show(input,item);
        if(response.state!=='success')return response;
      }
      const raced=store.pending(label);
      if(raced)return show(input,raced);
      const result=await plan(input);
      const step=result.steps?.[0];
      if(!step)return result;
      return show(input,store.saveStep(label,await review(step)));
    },
    async record({request,signature,hash,previewId}){
      if(!v.isHash(hash))throw Error('Expected original transaction hash');
      const input=await authorize({request,signature}),label=input.exporterLabel;
      const item=store.pending(label);
      if(!item||item.id!==previewId){
        const completed=store.completed(label,previewId);
        if(!completed||completed.hash!==hash.toLowerCase())throw Error('No matching reviewed onboarding step');
        if(executeRegistrar&&completed.step.stage==='register_exporter')throw Error('Registrar receipts are managed by the backend');
        const result=await recover({input,step:completed.step,hash:completed.hash});
        return {state:result.status,hash:completed.hash};
      }
      if(executeRegistrar&&item.step.stage==='register_exporter')throw Error('Registrar receipts are managed by the backend');
      return reconcile(input,store.recordHash(label,item.id,hash.toLowerCase()));
    }
  };
}

module.exports={onboardingData,openOnboardingStore,createOnboardingPlanner,createOnboardingWorkflow};
