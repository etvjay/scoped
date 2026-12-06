const test=require('node:test');
const assert=require('node:assert/strict');
const {createDealIntake}=require('./deal-intake.cjs');
const exporter='0x0000000000000000000000000000000000000021';
const settlement='0x0000000000000000000000000000000000000022';
const asset='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const pair={mode:'sandbox',exporter,exporterName:'buyer.invoice-financing-sandbox.eth',
  config:{asset,settlement,business:3n,issuerX:4n,issuerY:5n}};
const terms={amountIn:100000000000000n,advance:1000000n,recipient:exporter,deadline:300n,nonce:1n};

test('intake derives quote and proof context from authenticated exporter and verified pairing',async()=>{
  const intake=createDealIntake({client:{getChainId:async()=>11155111,getBlock:async()=>({number:40n,timestamp:100n})},
    authenticate:async()=>exporter,lookupPairing:async(id,block)=>id==='pair'&&block===40n?pair:null,
    issuer:{publicKey:{issuerX:4n,issuerY:5n},issue:fields=>fields},
    market:async(_,args)=>args,store:{put:async({deal})=>deal}});
  assert.deepEqual(await intake.issue({pairingId:'pair',face:1250000n}),{business:3n,asset,face:1250000n});
  await assert.rejects(intake.quote({pairingId:'pair',terms:{...terms,advance:1000001n}}),/sandbox/i);
  await assert.rejects(intake.quote({pairingId:'pair',terms:{...terms,recipient:settlement}}),/recipient/i);
  const q=await intake.quote({pairingId:'pair',terms});
  const proof={a:[0n,0n],b:[[0n,0n],[0n,0n]],c:[0n,0n],signals:Array(9).fill(0n),privateWitness:'discard'};
  const deal=await intake.attach({pairingId:'pair',dealId:'deal',terms,
    lenderSignature:{v:27,r:'0x'+'01'.repeat(32),s:'0x'+'02'.repeat(32),private:'discard'},proof,config:{settlement:exporter}});
  assert.equal(deal.config.settlement,settlement);
  assert.equal(deal.quoteDigest,q.quoteDigest);
  assert.equal(deal.proof.privateWitness,undefined);
  assert.equal(deal.lenderSignature.private,undefined);
});
