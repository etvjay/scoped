const {test}=require('node:test');
const assert=require('node:assert/strict');
const {hashTypedData}=require('viem');
const {DatabaseSync}=require('node:sqlite');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {serialize}=require('node:v8');
const {spawnSync}=require('node:child_process');
const {quoteData}=require('./signing.cjs');
const {projectPublicDeal,loadPublicCatalog}=require('./public-catalog.cjs');

const hex=(n,size)=>'0x'+n.toString(16).padStart(size*2,'0');
function fixture(){
  const terms={amountIn:100000000000000n,advance:1000000n,deadline:1000n,nonce:4n,recipient:hex(2,20)};
  const config={settlement:hex(1,20),lenderOwner:hex(5,20)};
  const quoteDigest=hashTypedData(quoteData({chainId:11155111,settlement:config.settlement,terms},1n));
  return {id:'synthetic-1',exporterName:'acme.invoice-financing-sandbox.eth',chainId:11155111,config,terms,quoteDigest,
    lenderSignature:{v:27,r:hex(1,32),s:hex(2,32),secret:'do not publish'},
    proof:{a:[1n,2n],b:[[3n,4n],[5n,6n]],c:[7n,8n],
      signals:[9n,10n,11n,12n,13n,14n,terms.advance,BigInt(quoteDigest)>>128n,BigInt.asUintN(128,BigInt(quoteDigest))],
      witness:'do not publish'},
    pairingId:'do not publish',invoice:'do not publish'};
}

test('public export and lookup retain exactly the intended deal fields',()=>{
  const deal=fixture(), projected=projectPublicDeal(deal);
  assert.deepEqual(Object.keys(projected).sort(),
    ['chainId','dealId','exporterName','lenderSignature','proof','quoteDigest','settlement','terms']);
  assert.doesNotMatch(JSON.stringify(projected),/do not publish|config|pairingId|witness/);
  assert.equal(projected.terms.advance,'1000000');
  const lookup=loadPublicCatalog([projected]);
  assert.equal(lookup(deal.id).proof.signals[0],9n);
  assert.equal(lookup('constructor'),undefined);
});

test('a catalog rejects extra fields, duplicate IDs and tampered public data',()=>{
  const entry=projectPublicDeal(fixture());
  for(const invalid of [
    [entry,entry],
    [{...entry,pairingId:'private'}],
    [{...entry,proof:{...entry.proof,witness:'private'}}],
    [{...entry,terms:{...entry.terms,advance:'999999'}}],
    [{...entry,terms:{...entry.terms,advance:'01000000'}}],
    [{...entry,proof:{...entry.proof,signals:entry.proof.signals.map((x,i)=>i===6?'1':x)}}],
    [{...entry,exporterName:'acme.unrelated.eth'}]
  ])assert.throws(()=>loadPublicCatalog(invalid),/Invalid public catalog/);
});

test('export command selects only the explicitly named deal',t=>{
  const dir=mkdtempSync(join(tmpdir(),'public-catalog-export-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'deals.db');
  const db=new DatabaseSync(path);
  const selected=fixture(), other={...selected,id:'not-requested'};
  db.exec('CREATE TABLE proved_deals (id TEXT PRIMARY KEY, payload BLOB NOT NULL)');
  for(const deal of [selected,other])db.prepare('INSERT INTO proved_deals VALUES(?,?)').run(deal.id,serialize(deal));
  db.close();
  const run=id=>spawnSync(process.execPath,[join(__dirname,'export-public-catalog.cjs'),path,id],{encoding:'utf8'});
  const exported=run(selected.id);
  assert.equal(exported.status,0,exported.stderr);
  assert.deepEqual(JSON.parse(exported.stdout),[projectPublicDeal(selected)]);
  const missing=run('missing-deal');
  assert.equal(missing.status,1);
  assert.equal(missing.stdout,'');
});
