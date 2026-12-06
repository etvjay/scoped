const {DatabaseSync}=require('node:sqlite');
const {serialize,deserialize}=require('node:v8');
const {isDeepStrictEqual}=require('node:util');
const {isAbsolute}=require('node:path');
const v=require('viem');
const {normalize}=require('viem/ens');
const {agentContext,validateProof}=require('./deal.cjs');
const {quoteData,verifySignature}=require('./signing.cjs');

function verifiedConfig(input){
  const keys=['settlement','verifier','asset','governed','lenderOwner','lenderAgent','broadcaster'];
  const cfg=Object.fromEntries(keys.map(key=>[key,v.getAddress(input[key])]));
  if(Object.values(cfg).includes(v.zeroAddress))throw Error('Invalid deal configuration');
  for(const key of ['business','issuerX','issuerY']){
    if(typeof input[key]!=='bigint'||input[key]<0n)throw Error('Invalid deal configuration');
    cfg[key]=input[key];
  }
  return cfg;
}

// The pairing configuration and verifier callback are trusted backend inputs.
function openDealStore(file){
  if(!isAbsolute(file))throw Error('Expected absolute deal store path');
  const db=new DatabaseSync(file);
  try{db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS proved_deals (id TEXT PRIMARY KEY, payload BLOB NOT NULL);`);}
  catch(error){db.close();throw error;}
  function get(id){
    const row=db.prepare('SELECT payload FROM proved_deals WHERE id=?').get(id);
    return row?deserialize(row.payload):null;
  }
  async function put({deal,now,blockNumber},verify){
    if(typeof deal.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(deal.id))throw Error('Invalid deal ID');
    const exporterName=normalize(deal.exporterName);
    if(!exporterName.endsWith('.eth')||exporterName.split('.').length!==3)throw Error('Expected exporter ENS name');
    const config=verifiedConfig(deal.config);
    const proof=await validateProof({deal:{...deal,config},proof:deal.proof,now,blockNumber},verify);
    const ctx=agentContext({...deal,config,proof});
    const digest=await verifySignature(quoteData(ctx,now),ctx.lenderSignature,config.lenderOwner);
    if(digest!==deal.quoteDigest)throw Error('Quote digest mismatch');
    if(deal.pairingId!==undefined&&!v.isHash(deal.pairingId))throw Error('Invalid pairing ID');
    const persisted={id:ctx.dealId,chainId:ctx.chainId,exporterName,config,terms:ctx.terms,quoteDigest:digest,
      ...(deal.pairingId!==undefined&&{pairingId:deal.pairingId.toLowerCase()}),
      lenderSignature:ctx.lenderSignature,proof:ctx.proof};
    db.prepare('INSERT OR IGNORE INTO proved_deals VALUES(?,?)').run(deal.id,serialize(persisted));
    const saved=get(deal.id);
    if(!isDeepStrictEqual(saved,persisted))throw Error('A different deal already exists at this ID');
    return saved;
  }
  return {get,put,close:()=>db.close()};
}

module.exports={openDealStore};
