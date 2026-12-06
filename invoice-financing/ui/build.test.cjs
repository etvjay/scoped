const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,readFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');

test('the static build includes a wallet-free demo and the verified receipt',t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-ui-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const result=spawnSync(process.execPath,[join(__dirname,'build.cjs'),dir],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const read=name=>readFileSync(join(dir,name),'utf8');
  assert.match(read('index.html'),/href="demo.html".*Open demo/);
  assert.match(read('demo.html'),/Recorded Sepolia run/);
  assert.match(read('demo.html'),/href="receipt.html"/);
  assert.match(read('receipt.html'),/Bloxchain internal transaction 4, status 6/);
  assert.match(read('receipt.html'),/Replacement settled · 1 USDC/);
  for(const name of ['index.html','demo.html','receipt.html']){
    const html=read(name);
    assert.match(html,/<html lang="en" data-theme="dark">/);
    assert.match(html,/Content-Security-Policy/);
    assert.doesNotMatch(html,/'unsafe-inline'|<script>/);
    assert.match(html,/<script src="theme.js"><\/script>/);
  }
  assert.match(read('demo.html'),/aria-current="step"/);
  assert.doesNotMatch(read('demo.html'),/<footer/);
  assert.match(read('demo.html'),/href="index.html"[^>]*>Website/);
  assert.match(read('theme.js'),/invoice-ui-theme/);
});
