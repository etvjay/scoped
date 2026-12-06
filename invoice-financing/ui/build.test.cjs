const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,readFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');
const {readdirSync}=require('node:fs');

test('public read-only build links to the workspace without publishing write surfaces',t=>{
  const dir=mkdtempSync(join(tmpdir(),'scoped-read-only-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const result=spawnSync(process.execPath,[join(__dirname,'build.cjs'),dir],{encoding:'utf8',
    env:{...process.env,SCOPED_PUBLIC_READ_ONLY:'1',VERCEL:'1',SCOPED_RAILWAY_ORIGIN:'https://unused.example',
      INVOICE_UI_PROOF_DIR:'/not-used-for-public-read-only'}});
  assert.equal(result.status,0,result.stderr);
  const read=name=>readFileSync(join(dir,name),'utf8');
  assert.match(read('index.html'),/href="workspace.html">Explore the workspace/);
  const page=read('workspace.html');
  assert.match(page,/Read-only/);
  assert.match(page,/href="#walkthrough"/);
  assert.match(page,/Bring your own/);
  assert.match(page,/connect-src 'none'/);
  assert.doesNotMatch(page,/<form\b|src="[^"]*\.mjs"|Connect wallet/);
  assert.deepEqual(readdirSync(dir).sort(),['agent-quickstart.html','app.html','demo.html','demo.js','favicon.svg',
    'index.html','receipt.html','replay-data.js','site.css','site.js','styles.css','theme.js','vendor','workspace.html']);
});

test('the static build includes a wallet-free demo and the verified receipt',t=>{
  const dir=mkdtempSync(join(tmpdir(),'invoice-ui-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const result=spawnSync(process.execPath,[join(__dirname,'build.cjs'),dir],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const read=name=>readFileSync(join(dir,name),'utf8');
  assert.match(read('index.html'),/<h1[^>]*><span>Give the agent the task\.<\/span> Keep control\.<\/h1>/);
  assert.match(read('index.html'),/without handing over the underlying record/);
  const sections=[...read('index.html').matchAll(/<section id="(problem|use-case|walkthrough|privacy|why-scoped)"[^>]*>([\s\S]*?)<\/section>/g)];
  assert.deepEqual(sections.map(([,id])=>id),['problem','use-case','walkthrough','privacy','why-scoped']);
  assert.match(sections[0][2],/broad wallet permission/);
  assert.match(sections[1][2],/Invoice financing is the first example/);
  assert.match(sections[2][2],/ENSv2[\s\S]*Bloxchain[\s\S]*Uniswap v3/);
  const privacy=sections[3][2];
  assert.match(privacy,/no more than 80%/);
  assert.match(privacy,/The issuer sees the details it attests to/);
  assert.match(privacy,/The payout is public/);
  assert.match(privacy,/genuine or collectible/);
  assert.match(sections[4][2],/1 test USDC/);
  assert.match(sections[4][2],/href="receipt.html"/);
  assert.match(read('index.html'),/href="app.html">Start on Sepolia/);
  assert.match(read('index.html'),/href="demo.html">Watch the replay/);
  assert.match(read('index.html'),/href="agent-quickstart.html">Agent quickstart/);
  assert.match(read('app.html'),/This static site can’t connect a wallet/);
  assert.match(read('app.html'),/href="demo.html"/);
  assert.match(read('agent-quickstart.html'),/read-only discovery/);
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
