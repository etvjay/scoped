const {test}=require('node:test');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const axe=require.resolve('axe-core/axe.min.js');

const origin=process.env.INVOICE_UI_TEST_URL;
for(const width of [390,1440])for(const theme of ['light','dark']){
  test(`guided demo at ${width}px in ${theme}`,async t=>{
    assert.ok(origin,'Set INVOICE_UI_TEST_URL to the built site');
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium',args:['--no-sandbox']});
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width,height:width===390?844:900},colorScheme:'light',bypassCSP:false});
    const errors=[];
    const external=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    page.on('request',request=>{if(!request.url().startsWith(origin))external.push(request.url());});
    const inspect=async name=>{
      await page.locator('h1').first().waitFor();
      await page.waitForLoadState('load');
      await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
      assert.equal(await page.locator('h1').count(),1);
      assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.evaluate(require('node:fs').readFileSync(axe,'utf8'));
      const violations=await page.evaluate(async()=>(await window.axe.run()).violations.map(({id,nodes})=>({id,targets:nodes.map(n=>n.target)})));
      assert.deepEqual(violations,[]);
      if(process.env.INVOICE_UI_SHOTS)await page.screenshot({path:join(process.env.INVOICE_UI_SHOTS,`${name}-${theme}-${width}.png`),animations:'disabled'});
    };
    await page.goto(new URL('index.html',origin).href);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Skip to content');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
    await page.locator('#main').evaluate(el=>el.blur());
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    if(theme==='light')await page.getByRole('button',{name:'Light theme'}).click();
    await inspect('home');
    for(const name of [/an agent needs to check the deal/i,/get paid before an invoice is due/i,/two separate checks/i,/keep the invoice private/i,/replace the agent.*keep the deal/i]){
      assert.ok(await page.getByRole('region',{name}).isVisible(),String(name));
    }
    if(width===1440){
      await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'How it works'}).click();
      assert.match(page.url(),/#walkthrough$/);
    }
    const checks=page.getByRole('region',{name:/two separate checks/i});
    for(const name of ['Prove the limit','Check who can accept','Pay the signed amount']){
      assert.ok(await checks.getByRole('heading',{name,exact:true}).isVisible());
    }
    assert.ok(await page.getByRole('region',{name:/keep the invoice private/i})
      .getByText(/genuine or collectible/).isVisible());
    assert.ok(await page.getByRole('link',{name:'See the transaction receipt'}).isVisible());
    await page.getByRole('main').getByRole('link',{name:'Start on Sepolia'}).click();
    await page.getByText('This static site can’t connect a wallet.',{exact:false}).waitFor();
    await page.getByRole('main').getByRole('link',{name:'Watch the replay'}).click();
    await inspect('demo');
    await page.getByRole('button',{name:'Collapse sidebar'}).click();
    assert.equal(await page.getByRole('button',{name:'Expand sidebar'}).getAttribute('aria-expanded'),'false');
    await page.getByRole('button',{name:'Expand sidebar'}).click();
    assert.equal(await page.getByRole('link',{name:'Website',exact:true}).isVisible(),true);
    const motion=()=>page.locator('[aria-current="step"] span').evaluate(el=>getComputedStyle(el).animationName);
    assert.equal(await motion(),'breathe');
    await page.getByRole('button',{name:'Calm water'}).click();
    assert.equal(await motion(),'none');
    await page.reload();
    assert.equal(await page.getByRole('button',{name:'Calm water'}).getAttribute('aria-pressed'),'true');
    assert.equal(await motion(),'none');
    await page.getByRole('button',{name:'Calm water'}).click();
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await motion(),'none');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.getByText('Quote and proof fingerprints').click();
    const fingerprints=await page.locator('aside code').allTextContents();
    assert.equal(fingerprints.length,2);
    await page.getByRole('button',{name:'See agent change'}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#replay-title').textContent(),'The exporter replaced the agent');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'replay-title');
    assert.match(await page.locator('[aria-current="step"]').textContent(),/Replace the agent/);
    await page.getByRole('button',{name:'Compare outcomes'}).click();
    assert.deepEqual(await page.locator('aside code').allTextContents(),fingerprints);
    assert.equal(await page.getByText('No exporter payout.',{exact:false}).count(),1);
    await inspect('outcome');
    await page.getByRole('button',{name:'Back',exact:true}).click();
    assert.match(await page.locator('[aria-current="step"]').textContent(),/Replace the agent/);
    await page.getByRole('button',{name:'Restart demo'}).click();
    assert.equal(await page.locator('#progress').textContent(),'Step 1 of 3');
    assert.equal(await page.getByRole('button',{name:'Back',exact:true}).isDisabled(),true);
    await page.getByRole('link',{name:'Fresh BYO checkpoint',exact:true}).click();
    assert.match(page.url(),/#byo$/);
    assert.equal(await page.getByText('This is a recorded checkpoint',{exact:false}).count(),1);
    await page.getByRole('button',{name:'See agent change'}).click();
    await page.getByRole('button',{name:'Compare outcomes'}).click();
    await page.getByRole('button',{name:'View verified receipt'}).click();
    await inspect('receipt');
    assert.equal(await page.getByRole('link',{name:'Verify close and payout'}).count(),1);
    await page.getByRole('button',{name:'Light theme'}).click();
    const switched=theme==='light'?'dark':'light';
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'),switched);
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
  });
}

test('static mode and script-free page still offer the receipt', async t=>{
  assert.ok(origin);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const staticPage=await browser.newPage();
  await staticPage.goto(new URL('index.html?scene=0',origin).href);
  assert.equal(await staticPage.locator('.scene-drawing').isVisible(),false);
  assert.equal(await staticPage.getByRole('link',{name:'Replacement paid'}).isVisible(),true);
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await page.goto(new URL('index.html?scene=0',origin).href);
  await page.getByRole('link',{name:'Old agent denied'}).click();
  assert.match(page.url(),/receipt\.html#event-2$/);
  assert.equal(await page.getByText('No exporter payout.',{exact:false}).count(),1);
  await page.goto(new URL('demo.html',origin).href);
  await page.getByRole('link',{name:'read the complete recorded run'}).click();
  assert.equal(await page.getByRole('link',{name:'Verify close and payout'}).count(),1);
});
