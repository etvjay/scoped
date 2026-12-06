const {DatabaseSync}=require('node:sqlite');
const {isAbsolute}=require('node:path');
const {getAddress,zeroAddress,isHash,parseAbi,encodeFunctionData}=require('viem');

const WETH='0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14';
const MAX_INPUT=100000000000000n;
const chainId=11155111;
const wethAbi=parseAbi(['function deposit() payable','function transfer(address,uint256) returns(bool)']);
const fundedStates=['reserved','funding_unknown','funded','spent'];

function address(value){
  const normalized=getAddress(value);
  if(normalized===zeroAddress)throw Error('Zero address');
  return normalized;
}
function checkAmount(amount){
  if(typeof amount!=='bigint'||amount<=0n||amount>MAX_INPUT)throw Error('Invalid WETH amount');
}
function planOwnFunding({chainId:network,lenderOwner,governed,amount}){
  if(network!==chainId)throw Error('Expected Sepolia');
  const from=address(lenderOwner),account=address(governed);
  checkAmount(amount);
  if(account===from)throw Error('Funding must target a separate governed account');
  return [
    {chainId,from,to:WETH,value:amount,data:encodeFunctionData({abi:wethAbi,functionName:'deposit'})},
    {chainId,from,to:WETH,value:0n,data:encodeFunctionData({abi:wethAbi,functionName:'transfer',args:[account,amount]})}
  ];
}

// Transition inputs are internal observations from a trusted chain reconciler, not API requests.
function openBudget({file,cap,treasury,cooldownSeconds}){
  if(!isAbsolute(file)||typeof cap!=='bigint'||cap<=0n||!Number.isSafeInteger(cooldownSeconds)||cooldownSeconds<0){
    throw Error('Invalid sandbox configuration');
  }
  treasury=address(treasury);
  const db=new DatabaseSync(file);
  const transaction=fn=>{
    db.exec('BEGIN IMMEDIATE');
    try {const result=fn();db.exec('COMMIT');return result;}
    catch(e){db.exec('ROLLBACK');throw e;}
  };
  try{
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS budget_config (id INTEGER PRIMARY KEY CHECK(id=1),
        cap TEXT NOT NULL, treasury TEXT NOT NULL, cooldown INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS reservations (requestId TEXT PRIMARY KEY, pairingId TEXT NOT NULL,
        exporter TEXT NOT NULL, governed TEXT NOT NULL, amount TEXT NOT NULL,
        expiresAt INTEGER NOT NULL, createdAt INTEGER NOT NULL, state TEXT NOT NULL,
        fundingHash TEXT UNIQUE, reclaimHash TEXT UNIQUE);
      CREATE INDEX IF NOT EXISTS reservations_exporter ON reservations(exporter);
      CREATE TABLE IF NOT EXISTS funding_intents (requestId TEXT PRIMARY KEY REFERENCES reservations(requestId),
        pendingFundingHash TEXT NOT NULL UNIQUE, fundingNonce INTEGER NOT NULL UNIQUE);`);
    transaction(()=>{
      db.prepare('INSERT OR IGNORE INTO budget_config VALUES (1,?,?,?)').run(String(cap),treasury,cooldownSeconds);
      const cfg=db.prepare('SELECT * FROM budget_config WHERE id=1').get();
      if(cfg.cap!==String(cap)||cfg.treasury!==treasury||cfg.cooldown!==cooldownSeconds)throw Error('Budget configuration mismatch');
    });
  }catch(e){db.close();throw e;}
  function get(id){
    const row=db.prepare(`SELECT r.*,i.pendingFundingHash,i.fundingNonce FROM reservations r
      LEFT JOIN funding_intents i USING (requestId) WHERE r.requestId=?`).get(id);
    return row?{...row,amount:BigInt(row.amount)}:null;
  }
  function committed(){
    return db.prepare(`SELECT amount FROM reservations WHERE state IN (?,?,?,?)`).all(...fundedStates)
      .reduce((sum,row)=>sum+BigInt(row.amount),0n);
  }
  function reserve({requestId,pairingId,exporter,governed,amount,expiresAt},now){
    checkAmount(amount);
    if(![requestId,pairingId].every(s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s)))throw Error('Invalid reservation ID');
    exporter=address(exporter);governed=address(governed);
    if(governed===treasury||governed===exporter)throw Error('Invalid governed account');
    return transaction(()=>{
      const old=get(requestId);
      if(old){
        if(old.pairingId!==pairingId||old.exporter!==exporter||old.governed!==governed||
          old.amount!==amount||old.expiresAt!==expiresAt)throw Error('Reservation request conflict');
        return old;
      }
      if(!Number.isSafeInteger(now)||!Number.isSafeInteger(expiresAt)||expiresAt<=now)throw Error('Invalid expiry');
      const history=db.prepare('SELECT createdAt,state FROM reservations WHERE exporter=? ORDER BY createdAt DESC').all(exporter);
      if(history.some(x=>['reserved','funding_unknown','funded'].includes(x.state)))throw Error('Exporter has an active reservation');
      if(history.length&&now-history[0].createdAt<cooldownSeconds)throw Error('Exporter cooldown');
      if(committed()+amount>cap)throw Error('Sandbox capacity exhausted');
      db.prepare(`INSERT INTO reservations
        (requestId,pairingId,exporter,governed,amount,expiresAt,createdAt,state)
        VALUES (?,?,?,?,?,?,?,'reserved')`).run(requestId,pairingId,exporter,governed,String(amount),expiresAt,now);
      return get(requestId);
    });
  }
  function transition(id,expected,next,verify=()=>{}){
    return transaction(()=>{
      const row=get(id);
      if(!row||row.state!==expected)throw Error('Invalid reservation transition');
      verify(row);
      db.prepare('UPDATE reservations SET state=? WHERE requestId=?').run(next,id);
      return get(id);
    });
  }
  const requireExpired=(row,now)=>{
    if(!Number.isSafeInteger(now)||now<row.expiresAt)throw Error('Reservation expiry not reached');
  };
  const checkReceipt=(r,from,to,amount)=>{
    if(!r||!isHash(r.hash)||address(r.from)!==from||address(r.to)!==to||r.amount!==amount)throw Error('Unexpected transfer receipt');
    const hash=r.hash.toLowerCase();
    if(db.prepare('SELECT 1 FROM reservations WHERE fundingHash=? OR reclaimHash=?').get(hash,hash))throw Error('Transfer receipt already used');
    return hash;
  };
  return {
    close:()=>db.close(),get,committed,reserve,treasury,
    beginFunding:(id,now,intent)=>transition(id,'reserved','funding_unknown',row=>{
      if(!Number.isSafeInteger(now)||now<row.createdAt||now>=row.expiresAt)throw Error('Reservation expiry or clock mismatch');
      if(intent){
        if(!isHash(intent.hash)||!Number.isSafeInteger(intent.nonce)||intent.nonce<0)throw Error('Invalid funding intent');
        db.prepare('INSERT INTO funding_intents VALUES (?,?,?)').run(id,intent.hash.toLowerCase(),intent.nonce);
      }
    }),
    confirmFunding:(id,receipt)=>transition(id,'funding_unknown','funded',row=>{
      const hash=checkReceipt(receipt,treasury,row.governed,row.amount);
      if(row.pendingFundingHash&&hash!==row.pendingFundingHash)throw Error('Receipt does not match funding intent');
      db.prepare('UPDATE reservations SET fundingHash=? WHERE requestId=?').run(hash,id);
    }),
    markSpent:id=>transition(id,'funded','spent'),
    expire:(id,now)=>transition(id,'reserved','expired_unfunded',row=>requireExpired(row,now)),
    confirmReclaim:(id,receipt,now)=>transition(id,'funded','reclaimed',row=>{
      requireExpired(row,now);
      const hash=checkReceipt(receipt,row.governed,treasury,row.amount);
      db.prepare('UPDATE reservations SET reclaimHash=? WHERE requestId=?').run(hash,id);
    })
  };
}

module.exports={WETH,MAX_INPUT,planOwnFunding,openBudget};
