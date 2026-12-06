const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,existsSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');

test('static build rejects a requested proof bundle it cannot verify',t=>{
  const output=mkdtempSync(join(tmpdir(),'scoped-proof-assets-'));
  t.after(()=>rmSync(output,{recursive:true,force:true}));
  const result=spawnSync(process.execPath,[join(__dirname,'build.cjs'),output],
    {encoding:'utf8',env:{...process.env,INVOICE_UI_PROOF_DIR:join(output,'missing')}});
  assert.notEqual(result.status,0);
  assert.match(result.stderr,/Reference proof assets did not match/);
  assert.equal(existsSync(join(output,'proof','invoice.zkey')),false);
});

test('static build stages only public reference assets when explicitly configured',
  {skip:!process.env.INVOICE_PROOF_DIR},t=>{
  const output=mkdtempSync(join(tmpdir(),'scoped-proof-assets-'));
  t.after(()=>rmSync(output,{recursive:true,force:true}));
  const result=spawnSync(process.execPath,[join(__dirname,'build.cjs'),output],
    {encoding:'utf8',env:{...process.env,INVOICE_UI_PROOF_DIR:process.env.INVOICE_PROOF_DIR}});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(require('node:fs').readdirSync(join(output,'proof')).sort(),
    ['invoice.wasm','invoice.zkey','manifest.json','snarkjs.min.js','verification.json']);
});
