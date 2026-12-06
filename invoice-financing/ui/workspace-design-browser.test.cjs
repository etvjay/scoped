const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const {createOnboardingServer}=require('../public/onboarding-http.cjs');

const preview=process.env.SCOPED_DESIGN_PREVIEW;
const token=preview&&readFileSync(0,'utf8').trim();
const original='https://invoice-financing-demo.vercel.app/demo.html';
const axe=readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');

for(const width of [390,1440])test(`workspace keeps the original in-app design at ${width}px`,async t=>{
  let url=preview&&new URL('/workspace.html',preview).href;
  const proofDir=process.env.INVOICE_PROOF_DIR;
  if(preview)assert.ok(token,'Pipe the short-lived preview OIDC token to stdin');
  else{
    const server=createOnboardingServer({}, {serveWeb:true,proofDir,sandboxConfigured:false});
    server.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    url=`http://127.0.0.1:${server.address().port}/`;
  }
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width,height:width===390?844:900}});
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{
    if(msg.type()!=='error')return;
    const knownOptionalMiss=!preview&&!proofDir&&msg.location().url===new URL('/proof/manifest.json',url).href
      &&msg.text().includes('404');
    if(!knownOptionalMiss)errors.push(msg.text());
  });
  if(preview)await page.route(new URL(preview).origin+'/**',
    route=>route.continue({headers:{...route.request().headers(),'x-vercel-trusted-oidc-idp-token':token}}));
  const look=()=>page.evaluate(async()=>{
    await document.fonts.ready;
    const workspace=document.querySelector('.workspace'),sidebar=document.querySelector('.sidebar');
    return {
      surface:getComputedStyle(workspace).backgroundColor,canvas:getComputedStyle(document.body).backgroundColor,
      font:getComputedStyle(document.body).fontFamily,geist:[...document.fonts].some(font=>font.family==='Geist'&&font.status==='loaded'),
      sidebar:getComputedStyle(sidebar).position,radius:getComputedStyle(workspace).borderRadius
    };
  });
  const theme=page.getByRole('button',{name:'Light theme'});
  const snapshot=async name=>{
    if(process.env.INVOICE_UI_SHOTS)await page.screenshot({
      path:join(process.env.INVOICE_UI_SHOTS,`${name}-${width}.png`),animations:'disabled'
    });
  };
  let reference;
  if(preview){
    assert.equal((await page.goto(original)).status(),200);
    const dark=await look();
    await snapshot('original-dark');
    await theme.click();
    reference={dark,light:await look()};
  }
  if(preview){
    assert.equal((await page.goto(preview)).status(),200);
    const story=page.getByRole('region',{name:/keep the invoice private/i});
    await story.scrollIntoViewIfNeeded();
    for(const name of [/an agent needs to check the deal/i,/get paid before an invoice is due/i,/two separate checks/i,/keep the invoice private/i,/replace the agent.*keep the deal/i]){
      assert.ok(await page.getByRole('region',{name}).isVisible(),String(name));
    }
    assert.ok(await story.getByText(/no more than 80% of the invoice’s face value/).isVisible());
    assert.ok(await story.getByText(/The issuer sees the details it attests to/).isVisible());
    assert.ok(await story.getByText(/The payout is public/).isVisible());
    assert.ok(await story.getByText(/genuine or collectible/).isVisible());
    assert.ok(await page.getByRole('region',{name:/replace the agent.*keep the deal/i}).getByText(/exporter received 1 test USDC/).isVisible());
    assert.equal(await page.getByRole('link',{name:'See the transaction receipt'}).getAttribute('href'),'receipt.html');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.evaluate(axe);
    assert.deepEqual(await page.evaluate(async()=>(await window.axe.run()).violations.map(({id})=>id)),[]);
    if(process.env.INVOICE_UI_SHOTS)await story.screenshot({
      path:join(process.env.INVOICE_UI_SHOTS,`landing-privacy-${width}.png`),animations:'disabled'
    });
    if(process.env.INVOICE_UI_SHOTS)await page.locator('#walkthrough').screenshot({
      path:join(process.env.INVOICE_UI_SHOTS,`landing-flow-${width}.png`),animations:'disabled'
    });
    await page.getByRole('main').getByRole('link',{name:'Start on Sepolia'}).click();
    await page.waitForURL(url);
  }else assert.equal((await page.goto(url)).status(),200);
  assert.equal(await page.getByRole('heading',{name:'Sepolia workspace',exact:true}).count(),1);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Skip to content');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
  await page.getByRole('button',{name:'Collapse sidebar'}).click();
  assert.equal(await page.getByRole('button',{name:'Expand sidebar'}).getAttribute('aria-expanded'),'false');
  await page.getByRole('button',{name:'Expand sidebar'}).click();
  for(const [name,canvas,surface] of [
    ['dark','rgb(10, 10, 11)','rgb(17, 17, 19)'],['light','rgb(233, 233, 231)','rgb(244, 244, 243)']
  ]){
    if(name==='light')await theme.click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),name);
    const actual=await look();
    assert.equal(actual.canvas,canvas);
    assert.equal(actual.surface,surface);
    assert.match(actual.font,/^Geist,/);
    assert.ok(actual.geist);
    if(reference)assert.deepEqual(actual,reference[name]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.evaluate(axe);
    assert.deepEqual(await page.evaluate(async()=>(await window.axe.run()).violations
      .map(({id,nodes})=>({id,targets:nodes.map(n=>n.target)}))),[]);
    await page.evaluate(()=>scrollTo(0,0));
    await snapshot('workspace-'+name);
  }
  await page.getByText(/no browser wallet detected/i).waitFor();
  assert.ok(await page.getByRole('button',{name:'Connect wallet'}).isDisabled());
  const funding=page.getByRole('region',{name:'2. Choose funding'});
  await funding.getByRole('heading',{name:'Sandbox',exact:true}).waitFor();
  await funding.getByText(/shared pool of test WETH/).waitFor();
  await funding.getByText(/Sandbox funding is not configured in this workspace/).waitFor();
  await funding.getByRole('heading',{name:'Bring your own',exact:true}).waitFor();
  await funding.getByText(/The lender supplies the test WETH/).waitFor();
  await funding.getByText(/Both modes require Sepolia test ETH for gas/).waitFor();
  if(process.env.INVOICE_UI_SHOTS)await funding.screenshot({
    path:join(process.env.INVOICE_UI_SHOTS,`funding-guide-${width}.png`),animations:'disabled'
  });
  await page.addInitScript(()=>{
    let chain='0x1';
    window.ethereum={request:async({method})=>{
      if(method==='eth_requestAccounts'||method==='eth_accounts')return ['0x0000000000000000000000000000000000000001'];
      if(method==='eth_chainId')return chain;
      if(method==='wallet_switchEthereumChain'){chain='0xaa36a7';return;}
      throw Error('Unexpected wallet method');
    }};
  });
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await page.getByRole('button',{name:'Connect wallet'}).click();
  await page.getByRole('button',{name:'Switch to Sepolia'}).click();
  await page.getByRole('radio',{name:/sandbox/i}).check();
  await page.getByText('Sandbox selected. No funds have been reserved.').waitFor();
  await page.getByRole('radio',{name:/bring your own/i}).check();
  await page.getByText('Bring your own selected. No funds have moved.').waitFor();
  assert.ok(await page.getByRole('textbox',{name:'Exporter label'}).isEnabled());
  await page.getByRole('textbox',{name:'Exporter label'}).fill('keep-this-draft');
  await page.locator('.sidebar').evaluate(el=>el.dataset.testIdentity='original');
  await page.getByRole('link',{name:'Recorded walkthrough'}).click();
  await page.getByRole('heading',{name:/replace the agent.*keep the deal/i}).waitFor();
  assert.equal(new URL(page.url()).pathname,new URL(url).pathname,'Walkthrough must stay in the workspace');
  assert.equal(await page.locator('.sidebar').getAttribute('data-test-identity'),'original');
  assert.equal(await page.getByRole('link',{name:'Recorded walkthrough'}).getAttribute('aria-current'),'page');
  await page.getByRole('button',{name:'See agent change'}).click();
  await page.getByRole('heading',{name:'The exporter replaced the agent'}).waitFor();
  await page.goBack();
  assert.equal(await page.getByRole('textbox',{name:'Exporter label'}).inputValue(),'keep-this-draft');
  assert.ok(await page.getByRole('radio',{name:/bring your own/i}).isChecked());
  await page.goForward();
  await page.getByRole('heading',{name:'The exporter replaced the agent'}).waitFor();
  await page.getByRole('link',{name:'Invoice financing',exact:true}).click();
  assert.equal(await page.getByRole('textbox',{name:'Exporter label'}).inputValue(),'keep-this-draft');
  assert.equal(await page.locator('.sidebar').getAttribute('data-test-identity'),'original');
  await page.goto(url+'#walkthrough');
  await page.reload();
  await page.getByRole('button',{name:'See agent change'}).click();
  await page.getByRole('button',{name:'Compare outcomes'}).click();
  await page.getByText(/No exporter payout/).waitFor();
  assert.equal(await page.getByRole('button',{name:'View verified receipt'}).count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
});
