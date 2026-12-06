const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const {groth16}=require('snarkjs');
const {parseAbiParameters,encodeAbiParameters,keccak256}=require('viem');
const {createDemoIssuer,proveCredential}=require('./credential.cjs');
const asset='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const fields={business:7n,asset,face:1250000n};

test('issuer and local prover exchange a credential, not an issuer key or a private agent payload',async t=>{
  t.after(async()=>{await globalThis.curve_bn128?.terminate();});
  const dir=process.env.INVOICE_PROOF_DIR;
  assert.ok(dir,'Set INVOICE_PROOF_DIR to the development proof artifacts');
  const issuer=await createDemoIssuer(Buffer.alloc(32,24));
  const credential=issuer.issue(fields);
  assert.notEqual(credential.invoiceId,issuer.issue(fields).invoiceId);
  assert.throws(()=>issuer.issue({...fields,face:0n}),/invoice field/);
  const quoteDigest=keccak256(encodeAbiParameters(parseAbiParameters('uint256'),[45n]));
  const deal={quoteDigest,advance:1000000n,business:7n,asset,...issuer.publicKey};
  const p=await proveCredential({dir,credential,deal});
  assert.deepEqual(Object.keys(p).sort(),['a','b','c','signals']);
  const vk=JSON.parse(await readFile(join(dir,'verification.json'),'utf8'));
  assert.equal(await groth16.verify(vk,p.signals,{
    pi_a:[...p.a,1n].map(String),pi_b:[...p.b.map(([a,b])=>[String(b),String(a)]),['1','0']],
    pi_c:[...p.c,1n].map(String),protocol:'groth16',curve:'bn128'
  }),true);
  assert.deepEqual(p.signals.slice(4),[7n,BigInt(asset),1000000n,
    BigInt(quoteDigest)>>128n,BigInt.asUintN(128,BigInt(quoteDigest))]);
  await assert.rejects(proveCredential({dir,credential,deal:{...deal,advance:1000001n}}),/80% cap/);
  await assert.rejects(proveCredential({dir,credential,deal:{...deal,business:8n}}),/credential binding/);
  await assert.rejects(proveCredential({dir,credential:{...credential,face:credential.face+1n},deal}),/credential signature/);
});
