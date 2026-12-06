const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const axe=readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const origin=process.env.INVOICE_UI_TEST_URL;
const publicPaths=new Set(['/','/workspace.html','/receipt.html','/favicon.svg','/theme.js','/site.js',
  '/styles.css','/site.css','/replay-data.js','/demo.js','/vendor/Geist.woff2','/vendor/GeistMono.woff2']);

for(const width of [390,1440])for(const theme of ['light','dark']){
  test(`public workspace at ${width}px in ${theme}`,async t=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium',args:['--no-sandbox']});
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width,height:900}});
    const unexpected=[];
    page.on('pageerror',error=>unexpected.push(error.message));
    page.on('console',msg=>{if(msg.type()==='error')unexpected.push(msg.text());});
    page.on('request',request=>{
      const url=new URL(request.url());
      if(url.origin!==new URL(origin).origin||request.method()!=='GET'||!publicPaths.has(url.pathname)||
        ['fetch','xhr','websocket'].includes(request.resourceType()))unexpected.push(url.href);
    });
    await page.addInitScript(()=>{
      Object.defineProperty(window,'ethereum',{get(){throw new Error('Public page read the wallet provider');}});
    });
    const inspect=async name=>{
      await page.waitForLoadState('domcontentloaded');
      await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
      assert.equal(await page.getByRole('heading',{level:1}).count(),1);
      assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(await page.locator('form').count(),0);
      await page.evaluate(axe);
      assert.deepEqual(await page.evaluate(async()=>(await window.axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])),[]);
      if(process.env.INVOICE_UI_SHOTS)await page.screenshot({path:join(process.env.INVOICE_UI_SHOTS,`public-${name}-${theme}-${width}.png`),animations:'disabled'});
    };
    await page.goto(new URL('/',origin).href);
    if(theme==='light')await page.getByRole('button',{name:'Light theme'}).click();
    await page.getByRole('main').getByRole('link',{name:'Explore the workspace'}).click();
    await page.getByRole('heading',{name:'Bring your own',exact:true}).waitFor();
    await inspect('workspace');
    const nav=page.getByRole('navigation',{name:'Workspace navigation'});
    const sidebar=await nav.elementHandle();
    const link=nav.getByRole('link',{name:'Recorded walkthrough'});
    await link.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button',{name:'See agent change'}).waitFor();
    assert.equal(await page.evaluate(el=>document.querySelector('#app-nav')===el,sidebar),true);
    assert.equal(await link.getAttribute('aria-current'),'page');
    assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H1');
    await page.goBack();
    await page.getByRole('heading',{name:'How funding works'}).waitFor();
    await page.goForward();
    await page.getByRole('button',{name:'See agent change'}).click();
    await page.getByRole('button',{name:'Compare outcomes'}).click();
    await page.getByText('No exporter payout.',{exact:false}).waitFor();
    await inspect('outcome');
    await page.getByRole('button',{name:'View verified receipt'}).click();
    await page.getByRole('link',{name:'Verify close and payout'}).waitFor();
    assert.match(page.url(),/receipt\.html/);
    await page.goto(new URL('/workspace.html#walkthrough',origin).href);
    await page.getByRole('button',{name:'See agent change'}).waitFor();
    assert.equal(await link.getAttribute('aria-current'),'page');
    assert.deepEqual(unexpected,[]);
  });
}

test('public workspace without JavaScript links to the complete receipt',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await page.goto(new URL('/workspace.html',origin).href);
  await page.getByRole('link',{name:'Recorded walkthrough',exact:true}).click();
  assert.match(page.url(),/#walkthrough$/);
  await page.getByRole('link',{name:'read the complete recorded run'}).click();
  await page.getByRole('link',{name:'Verify close and payout'}).waitFor();
});
