const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {quoteData}=require('./signing.cjs');
const {openDealStore}=require('./deal-store.cjs');
const address=n=>v.getAddress(v.toHex(n,{size:20}));

test('persist once after validating proof and owner signature; never write the credential or witness',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-deal-store-')),file=join(dir,'deals.db');
  let store=openDealStore(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true});});
  const owner=privateKeyToAccount(v.keccak256(v.toHex('local store test lender')));
  const chainId=11155111,settlement=address(5),asset=address(6),now=1000n,blockNumber=22n;
  const terms={amountIn:100000000000000n,advance:1000000n,recipient:address(4),deadline:2000n,nonce:1n};
  const typed=quoteData({chainId,settlement,terms},now),quoteDigest=v.hashTypedData(typed);
  const {r,s,v:recovery}=v.parseSignature(await owner.signTypedData(typed));
  const config={verifier:address(7),governed:address(8),lenderAgent:address(9),broadcaster:address(10),
    lenderOwner:owner.address,issuerX:4n,issuerY:5n,business:6n,asset,settlement};
  const digest=BigInt(quoteDigest);
  const proof={a:[1n,2n],b:[[3n,4n],[5n,6n]],c:[7n,8n],
    signals:[9n,10n,4n,5n,6n,BigInt(asset),terms.advance,digest>>128n,BigInt.asUintN(128,digest)],
    witness:{face:1250000n}};
  const deal={id:'new-deal',chainId,exporterName:'fresh.financing.eth',terms,config,quoteDigest,
    lenderSignature:{r,s,v:Number(recovery)},proof,credential:{face:1250000n}};
  const parameters={deal,now,blockNumber};
  await assert.rejects(store.put(parameters,async()=>false),/verifier/);
  assert.equal(store.get(deal.id),null);
  await store.put(parameters,async()=>true);
  store.close();store=openDealStore(file);
  const saved=store.get(deal.id);
  assert.equal(saved.credential,undefined);
  assert.equal(saved.proof.witness,undefined);
  assert.equal(saved.terms.deadline,2000n);
  assert.deepEqual(await store.put(parameters,async()=>true),saved);
  await assert.rejects(store.put({...parameters,deal:{...deal,exporterName:'other.financing.eth'}},async()=>true),/already exists/);
});
