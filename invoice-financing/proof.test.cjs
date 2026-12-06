const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const {groth16}=require('snarkjs');
const {fixture,prove}=require('./proof.cjs');

test('real proof at the cap, stable tag and tamper rejection',async t=>{
  // snarkjs 0.7.6 caches the verifier's worker pool without closing it.
  t.after(async()=>{ await globalThis.curve_bn128?.terminate(); });
  const dir=process.env.INVOICE_PROOF_DIR;
  assert.ok(dir,'Set INVOICE_PROOF_DIR to the development proof artifacts');
  const vk=JSON.parse(await readFile(join(dir,'verification.json'),'utf8'));
  const input=await fixture({invoiceId:1029384756n,face:100n,business:7n,asset:8n,advance:80n,
    quote:'0x1234',secret:Buffer.alloc(32,12)});
  const {proof,publicSignals}=await prove(dir,input);
  assert.deepEqual(publicSignals.slice(2),[
    input.issuerX,input.issuerY,7n,8n,80n,0n,0x1234n
  ].map(String));
  assert.equal(await groth16.verify(vk,publicSignals,proof),true);
  const changed=[...publicSignals];
  changed[8]='4661';
  assert.equal(await groth16.verify(vk,changed,proof),false);
  await assert.rejects(prove(dir,{...input,advance:81n}));
  await assert.rejects(prove(dir,{...input,face:101n}));
  const second=await prove(dir,{...input,quoteLo:4661n});
  assert.equal(second.publicSignals[0],publicSignals[0]);
  assert.notEqual(second.publicSignals[1],publicSignals[1]);
});
