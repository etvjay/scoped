const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const v=require('viem');
const {openCloseJournal}=require('./close-journal.cjs');
const bytes=(n,size)=>v.toHex(n,{size});
const tx=(n,delegate=21,dealId='deal-a')=>({dealId,quoteDigest:bytes(9,32),
  hash:bytes(n,32),broadcaster:bytes(12,20),nonce:n,delegate:bytes(delegate,20)});

test('a pending close blocks a competing attempt across independent connections and after restart',t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-journal-'));
  const file=join(dir,'close.db');
  let a=openCloseJournal(file),b=openCloseJournal(file);
  t.after(()=>{a.close();b.close();rmSync(dir,{recursive:true});});
  assert.equal(a.begin(tx(1)).started,true);
  assert.equal(b.begin(tx(2)).started,false);
  const other=b.begin(tx(2,22));
  assert.equal(other.started,false);
  assert.equal(other.attempt.hash,tx(1).hash);
  a.close();a=openCloseJournal(file);
  assert.equal(a.get('deal-a').state,'unverified');
  assert.equal(a.get('deal-a').nonce,1);
  assert.throws(()=>a.record('deal-a',{hash:tx(2).hash,state:'confirmed'}),/original hash/);
  assert.throws(()=>a.begin({...tx(3),quoteDigest:bytes(10,32)}),/quote/);
});

test('only a different delegate can replace a verified denial, never a confirmed close',t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-journal-'));
  const j=openCloseJournal(join(dir,'close.db'));
  t.after(()=>{j.close();rmSync(dir,{recursive:true});});
  j.begin(tx(1));
  j.record('deal-a',{hash:tx(1).hash,state:'denied',internalId:4n,bloxStatus:6});
  assert.equal(j.begin(tx(2)).started,false);
  assert.equal(j.begin(tx(2,22)).started,true);
  j.record('deal-a',{hash:tx(2).hash,state:'confirmed',blockNumber:22n,bloxStatus:5,payout:1000000n});
  assert.equal(j.get('deal-a').payout,1000000n);
  assert.equal(j.begin(tx(3,23)).started,false);
  assert.throws(()=>j.begin(tx(2,22,'deal-b')),/broadcast nonce/);
});
