const {DatabaseSync}=require('node:sqlite');
const {isAbsolute}=require('node:path');
const {getAddress,isHash,zeroAddress}=require('viem');
const {serialize,deserialize}=require('node:v8');

function openCloseJournal(file){
  if(!isAbsolute(file))throw Error('Expected absolute close journal path');
  const db=new DatabaseSync(file);
  try{db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS close_attempts (
      id INTEGER PRIMARY KEY, dealId TEXT NOT NULL, quoteDigest TEXT NOT NULL, hash TEXT UNIQUE NOT NULL,
      broadcaster TEXT NOT NULL, nonce INTEGER NOT NULL, delegate TEXT NOT NULL,
      state TEXT NOT NULL, internalId TEXT, bloxStatus INTEGER, blockNumber TEXT, payout TEXT,
      UNIQUE(broadcaster,nonce));
    CREATE INDEX IF NOT EXISTS close_attempts_deal ON close_attempts(dealId,id);
    CREATE TABLE IF NOT EXISTS close_drafts (
      dealId TEXT NOT NULL, delegate TEXT NOT NULL, payload BLOB NOT NULL,
      PRIMARY KEY (dealId,delegate));`);
  }catch(error){db.close();throw error;}
  function atomic(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const value=fn();db.exec('COMMIT');return value;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function get(dealId){
    const row=db.prepare('SELECT * FROM close_attempts WHERE dealId=? ORDER BY id DESC LIMIT 1').get(dealId);
    if(!row)return null;
    const {id,...result}=row;
    for(const key of ['internalId','blockNumber','payout']){
      if(result[key]!==null)result[key]=BigInt(result[key]);
    }
    return result;
  }
  function begin({dealId,quoteDigest,hash,broadcaster,nonce,delegate}){
    if(typeof dealId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(dealId)||![quoteDigest,hash].every(isHash)||
      !Number.isSafeInteger(nonce)||nonce<0)throw Error('Invalid close attempt');
    broadcaster=getAddress(broadcaster);delegate=getAddress(delegate);
    if([broadcaster,delegate].includes(zeroAddress))throw Error('Invalid close signer');
    quoteDigest=quoteDigest.toLowerCase();hash=hash.toLowerCase();
    return atomic(()=>{
      const previous=get(dealId);
      if(previous){
        if(previous.quoteDigest!==quoteDigest)throw Error('Close quote changed');
        const seen=db.prepare('SELECT 1 FROM close_attempts WHERE dealId=? AND delegate=?').get(dealId,delegate);
        if(previous.state!=='denied'||seen)return {started:false,attempt:previous};
      }
      if(db.prepare('SELECT 1 FROM close_attempts WHERE broadcaster=? AND nonce=?').get(broadcaster,nonce)){
        throw Error('Close broadcast nonce already journaled');
      }
      db.prepare(`INSERT INTO close_attempts(dealId,quoteDigest,hash,broadcaster,nonce,delegate,state)
        VALUES(?,?,?,?,?,?,'unverified')`).run(dealId,quoteDigest,hash,broadcaster,nonce,delegate);
      return {started:true,attempt:get(dealId)};
    });
  }
  // Internal only: outcomes come from the chain reader, not agent input.
  function record(dealId,{hash,state,internalId,bloxStatus,blockNumber,payout}){
    if(!isHash(hash)||!['submitted','unverified','denied','confirmed'].includes(state))throw Error('Invalid close result');
    return atomic(()=>{
      const previous=get(dealId);
      if(previous?.hash!==hash.toLowerCase())throw Error('Close result does not match original hash');
      if(previous.state==='denied'||previous.state==='confirmed'||state==='unverified')return previous;
      db.prepare(`UPDATE close_attempts SET state=?,internalId=?,bloxStatus=?,blockNumber=?,payout=? WHERE hash=?`)
        .run(state,internalId?.toString()??null,bloxStatus??null,blockNumber?.toString()??null,payout?.toString()??null,previous.hash);
      return get(dealId);
    });
  }
  function getDraft(dealId,delegate){
    const row=db.prepare('SELECT payload FROM close_drafts WHERE dealId=? AND delegate=?').get(dealId,getAddress(delegate));
    return row?deserialize(row.payload):null;
  }
  function saveDraft({dealId,delegate,quoteDigest,hash,step}){
    if(typeof dealId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(dealId)||![quoteDigest,hash].every(isHash)||
      !step||step.stage!=='close')throw Error('Invalid close review');
    delegate=getAddress(delegate);
    const draft={dealId,delegate,quoteDigest,hash,step};
    db.prepare('INSERT OR IGNORE INTO close_drafts VALUES (?,?,?)').run(dealId,delegate,serialize(draft));
    return getDraft(dealId,delegate);
  }
  return {get,begin,record,getDraft,saveDraft,close:()=>db.close()};
}

module.exports={openCloseJournal};
