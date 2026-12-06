const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {validateProof,agentContext}=require('./deal.cjs');
const address=n=>v.getAddress(v.toHex(n,{size:20}));
const digest=v.toHex(22,{size:32});
const terms={amountIn:100000000000000n,advance:1000000n,recipient:address(5),deadline:2000n,nonce:8n,face:999n};
const config={business:32n,issuerX:40n,issuerY:41n,asset:address(6),settlement:address(7),verifier:address(8)};
const deal={id:'deal-1',chainId:11155111,quoteDigest:digest,terms,config,lenderSignature:{v:27,r:v.toHex(1,{size:32}),s:v.toHex(2,{size:32})},
  face:7000000n,document:'private document'};
const proof={a:[1n,2n],b:[[3n,4n],[5n,6n]],c:[7n,8n],
  signals:[19n,0n,config.issuerX,config.issuerY,config.business,BigInt(config.asset),terms.advance,0n,22n],witness:{face:7n}};

test('validate proof requires bound public claims and a verifier result at the selected block',async()=>{
  const clean=await validateProof({deal,proof,now:1000n,blockNumber:22n},async(p,block,verifier)=>{
    assert.equal(p.witness,undefined);assert.equal(block,22n);assert.equal(verifier,config.verifier);return true;
  });
  assert.deepEqual(Object.keys(clean),['a','b','c','signals']);
  for(const index of [2,3,4,5,6,7,8]){
    const signals=[...proof.signals];signals[index]++;
    await assert.rejects(validateProof({deal,proof:{...proof,signals},now:1000n,blockNumber:22n},async()=>true),/binding/);
  }
  await assert.rejects(validateProof({deal,proof,now:2000n,blockNumber:22n},async()=>true),/expired/);
  await assert.rejects(validateProof({deal,proof,now:1000n,blockNumber:22n},async()=>false),/verifier/);
});

test('agent context is an allowlist and does not share the invoice or private witness',async()=>{
  const clean=await validateProof({deal,proof,now:1000n,blockNumber:22n},async()=>true);
  const context=agentContext({...deal,proof:clean});
  assert.equal(context.dealId,'deal-1');
  assert.equal(context.terms.advance,terms.advance);
  assert.equal(context.terms.face,undefined);
  assert.equal(context.face,undefined);
  assert.equal(context.document,undefined);
  assert.equal(context.proof.witness,undefined);
});
