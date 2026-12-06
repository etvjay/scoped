const icon = (name, cls='') => `<svg class="${cls}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${{
  deal:'<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h3"/>',
  rotate:'<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',
  receipt:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 10l3 3 5-5"/>',
  moon:'<path d="M20 15a8 8 0 0 1-11-11 8.5 8.5 0 1 0 11 11Z"/>',
  layout:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16"/>',
  arrow:'<path d="M6 18 18 6M9 6h9v9"/>',
  eth:'<path d="m12 3-5.5 9 5.5 3 5.5-3L12 3Zm-5.5 11 5.5 7 5.5-7"/>',
  mark:'<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 9h8m-8 4h5"/><circle class="bead" cx="17" cy="17" r="2.6"/>'
}[name]}</svg>`;
const steps = [
  ['Inspect the deal','Signed quote and proof','deal'],
  ['Replace the agent','Exporter changes the signer','rotate'],
  ['Compare outcomes','Denial and payout','receipt']
];
const pill = (tone,label) => `<span class="pill ${tone}"><i aria-hidden="true"></i>${label}</span>`;
const arrow = `<span class="arrow" aria-hidden="true">${icon('arrow')}</span>`;
const open = (label='Open demo', cls='primary') => `<a class="button ${cls}" href="demo.html">${label}${arrow}</a>`;
const logo = (siteRoot='') => `<a class="logo" href="${siteRoot}index.html" aria-label="Scoped home">${icon('mark')}</a>`;
const start = (cls='primary',readOnly=false) => `<a class="button ${cls}" href="${readOnly||process.env.VERCEL==='1'&&process.env.SCOPED_RAILWAY_ORIGIN?'workspace.html':'app.html'}">${readOnly?'Explore the workspace':'Start on Sepolia'}${arrow}</a>`;
const theme = `<button type="button" id="theme" class="icon-button" aria-label="Light theme" aria-pressed="false" hidden>${icon('moon')}</button>`;
const nav = (page,href,label,symbol,current=page===href) => `<a href="${href}"${current?' aria-current="page"':''}>${symbol?icon(symbol):''}<span>${label}</span></a>`;
const curves = (count,scale) => Array.from({length:count},(_,i)=>{
  const y = 4 + i * scale;
  return `<path d="M-30 ${y+i*2} C140 ${y-65} 230 ${y+58} 405 ${y+13} S680 ${y-56} 930 ${y+60} S1140 ${y+5} 1330 ${y-28}"/>`;
}).join('');
const scene = `<svg class="scene-drawing" aria-hidden="true" viewBox="0 0 1280 640" preserveAspectRatio="xMidYMax slice">
<defs><radialGradient id="halo"><stop stop-color="var(--white)" stop-opacity=".25"/><stop offset="1" stop-color="var(--white)" stop-opacity="0"/></radialGradient><pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".6" fill="var(--white)" opacity=".15"/></pattern></defs>
<ellipse cx="815" cy="315" rx="360" ry="252" fill="url(#halo)"/><circle class="scene-moon" cx="815" cy="307" r="24" fill="var(--white)" opacity=".86"/>
<path d="M0 425C220 405 310 463 545 417S865 479 1280 412V640H0Z" fill="var(--night)"/>
<path d="M0 412H1280V640H0Z" fill="url(#grain)" opacity=".55"/>
<g class="contours" transform="translate(0 404)">${curves(27,6)}</g></svg>`;
const footer = `<footer class="footer"><svg class="footer-lines" aria-hidden="true" viewBox="0 0 1280 250" preserveAspectRatio="xMidYMin slice">${curves(23,9)}</svg><div class="footer-content">${logo()}<p class="footer-title"><span>Replace the agent.</span> Keep the deal.</p><div class="actions">${open('Replay the run')}<a class="button" href="receipt.html">Read the receipt ${arrow}</a></div><div class="foot-base"><p>Recorded evidence. No wallet or transactions.</p><div><span>Ethereum Sepolia</span><span>Synthetic invoices</span><span>Not for real funds</span></div></div></div></footer>`;

function shell(page,title,body,script='',siteRoot='',{readOnly=false}={}) {
  const isWorkspace = page === 'workspace.html';
  const live = isWorkspace && !readOnly;
  const inApp = isWorkspace || page === 'demo.html';
  const appLinks = isWorkspace
    ? `<p class="eyebrow">Workspace</p>${nav(page,'#financing','Invoice financing','deal',true)}<p class="eyebrow">Learn</p>${nav(page,'#walkthrough','Recorded walkthrough','rotate')}${nav(page,siteRoot+'receipt.html','Receipt','receipt')}`
    : `<p class="eyebrow">Replay</p>${nav(page,'demo.html','Walkthrough','deal')}${nav(page,'#byo','Fresh BYO checkpoint','rotate')}<p class="eyebrow">Learn</p>${nav(page,'receipt.html','Receipt','receipt')}`;
  const chrome = inApp ? `<aside class="sidebar"><div class="brand-row">${logo(siteRoot)}<p><strong>Invoice financing</strong><small>Sepolia demo</small></p><button type="button" id="sidebar-toggle" class="icon-button" aria-label="Collapse sidebar" aria-controls="app-nav" aria-expanded="true" hidden>${icon('layout')}</button></div>
  <nav id="app-nav" aria-label="${isWorkspace?'Workspace':'Demo'} navigation">${appLinks}<a class="website" href="${siteRoot}index.html">Website ${icon('arrow')}</a></nav></aside>` :
    `<header class="nav-wrap"><nav class="nav-pill" aria-label="Main navigation">${logo()}<a class="wide-nav" href="index.html#walkthrough">How it works</a>${nav(page,'receipt.html','Receipt')}${theme}${start('nav-cta',readOnly)}</nav></header>`;
  return `<!doctype html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${live?'':`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src ${page==='app.html'&&!readOnly?"'self'":"'none'"}">`}
<meta name="description" content="Scoped separates proof of a fact from permission to act. Try the synthetic invoice financing example on Sepolia.">
<title>${title} | Scoped</title><script src="theme.js"></script>
<link rel="icon" href="favicon.svg"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="site.css">${live?'<link rel="stylesheet" href="style.css">':''}
<script src="site.js" defer></script>${script}</head><body class="${inApp?'app':'site'}">
<a class="skip" href="#main">Skip to content</a>${chrome}
<main id="main" tabindex="-1"${inApp?' class="workspace"':''}>${inApp?`<div class="app-bar">${theme}${live?`<span id="live-badge">${pill('info','Sepolia · test assets only')}</span><span id="replay-badge" hidden>${pill('neutral','Recorded · no wallet')}</span>`:pill('neutral',isWorkspace?'Read-only · no wallet':'Recorded · no wallet')}</div>`:''}${body}</main>
${inApp?'':footer}<button type="button" id="calm" class="calm" aria-pressed="false" hidden><span aria-hidden="true"></span>Calm water</button></body></html>`;
}

const home = (advance,readOnly=false) => `<div class="wrap">
<section class="hero-frame" aria-labelledby="home-title"><div class="hero-card">${scene}
<div class="hero-text"><p class="glass">${icon('eth')} Scoped <span>·</span> Ethereum Sepolia</p>
<h1 id="home-title"><span>Give the agent the task.</span> Keep control.</h1>
<p>Give an agent enough information to do its job without handing over the underlying record. Give it permission for one action, and take that permission away when you replace it.</p></div>
<section class="hero-proof" aria-labelledby="public-title">
<p class="eyebrow">What the agent sees</p><h2 id="public-title">Read the deal.<br>Not the invoice.</h2>
<div class="amount">${advance} <small>test USDC</small></div><p class="quiet">Signed advance in the historical run</p>
<dl class="facts"><div><dt>Lender quote</dt><dd>${pill('ok','Signed')}</dd></div><div><dt>Proof of the 80% cap</dt><dd>${pill('ok','Verified')}</dd></div><div><dt>Invoice and face value</dt><dd>${pill('neutral','Not shared')}</dd></div></dl>
<p class="quiet">${readOnly?'Explore the workspace and replay the recorded run. No wallet or new transactions.':'Try with test assets, or replay the recorded run without a wallet.'}</p>
<div class="actions">${start('primary',readOnly)}${open('Watch the replay','')}<a class="text-link" href="agent-quickstart.html">Agent quickstart ${arrow}</a></div></section>
<div class="scene-receipts" aria-label="Recorded evidence">${['Delegate changed','Old agent denied','Replacement paid'].map((label,i)=>`<a href="receipt.html#event-${i+1}">${pill(['info','warning','ok'][i],label)}</a>`).join('')}</div></div>
<div class="runs-on"><span class="eyebrow">Recorded on</span>${icon('eth')} <strong>Ethereum Sepolia</strong><span>·</span><span>Synthetic invoices. No real credit.</span></div></section>
<section id="problem" class="box" aria-labelledby="problem-title"><p class="eyebrow tag">The problem</p>
<div class="section-head"><h2 id="problem-title"><span>An agent needs to check the deal.</span><br>It doesn’t need the whole invoice.</h2><p>Giving an agent the full record and broad wallet permission is the easy way to delegate. It also reveals more than the agent needs to know and lets it do more than the job requires. Scoped separates what the agent can verify from what it can do.</p></div></section>
<section id="use-case" class="box" aria-labelledby="use-title"><p class="eyebrow tag">The use case</p>
<div class="section-head"><h2 id="use-title">Get paid before an invoice is due</h2><p>Invoice financing is the first example. An exporter needs cash before a customer pays an invoice. A lender offers an advance, and the exporter appoints an agent to accept it. This demo uses a synthetic invoice and test funds.</p></div></section>
<section id="walkthrough" class="box" aria-labelledby="flow-title"><p class="eyebrow tag">How it works</p>
<div class="section-head"><h2 id="flow-title"><span>One signed offer.</span><br>Two separate checks.</h2><p>The lender signs the offer. The settlement contract checks the proof against that offer and independently checks who can accept it.</p></div>
<div class="evidence-grid"><article class="panel">${icon('deal','disc')}<h3>Prove the limit</h3><p>The exporter makes a zero-knowledge proof on their device. It shows the signed advance is at most 80% of the invoice value the issuer attested to.</p></article>
<article class="panel">${icon('rotate','disc')}<h3>Check who can accept</h3><p>ENSv2 helps find the agent, but a name alone grants no authority. The contract checks the exporter’s current delegate. The lender’s Bloxchain account limits the agent to calling the settlement contract’s close function.</p></article>
<article class="panel dark">${icon('eth','disc')}<h3>Pay the signed amount</h3><p>If both checks pass, the contract swaps test WETH through Uniswap v3. It pays the exporter the exact advance in test USDC and returns any surplus to the lender’s governed account in the same transaction.</p></article></div></section>
<section id="privacy" class="box" aria-labelledby="privacy-title"><p class="eyebrow tag">Privacy</p>
<div class="section-head"><h2 id="privacy-title"><span>Prove the advance is within the limit.</span><br>Keep the invoice private.</h2></div>
<div class="evidence-grid"><article class="panel">${icon('deal','disc')}<h3>What the agent sees</h3><p>The agent gets the signed quote, including the advance amount, and a zero-knowledge proof that the advance is no more than 80% of the invoice’s face value.</p></article>
<article class="panel">${icon('receipt','disc')}<h3>What stays private</h3><p>The issuer sees the details it attests to. The agent gets neither the invoice nor its exact face value. The proof does not show that a real invoice is genuine or collectible.</p></article>
<article class="panel dark">${icon('eth','disc')}<h3>What’s public on Sepolia</h3><p>The payout is public. Anyone can see the settlement transaction, including the payout amount and recipient address.</p></article></div></section>
<section id="why-scoped" class="box" aria-labelledby="why-title"><p class="eyebrow tag">Why Scoped</p>
<div class="section-head"><h2 id="why-title"><span>Replace the agent.</span><br>Keep the deal.</h2><p>In the recorded Sepolia run, the exporter replaced the agent. The old agent’s acceptance was denied and paid nothing. The replacement used the same signed quote and proof, and the exporter received ${advance} test USDC.</p></div>
<div class="actions">${open('Watch the walkthrough')}<a class="button" href="receipt.html">See the transaction receipt ${arrow}</a></div>
<div class="hero-row"><div class="bento intro"><p class="eyebrow">The walkthrough</p><h3>One deal. Three steps.</h3></div>
${steps.map(([title,desc,symbol],i)=>`<a class="bento tile" href="${i===2?'receipt.html':'demo.html'}">${arrow}<span class="tile-art">${icon(symbol)}</span><strong>${title}</strong><small>${desc}</small></a>`).join('')}</div></section>
<section class="box"><p class="eyebrow tag">Good to know</p><div class="section-head"><h2>What the demo proves.</h2></div><div class="faq">
<details><summary>What does the 80% proof cover?</summary><p>It proves the signed advance is at most 80% of the issuer-attested synthetic invoice face value. It does not authenticate a real invoice or set a lender-configurable limit.</p></details>
<details><summary>Does the replay make a transaction?</summary><p>No. The replay never connects to a wallet or sends a transaction. ${readOnly?'The public workspace is read-only, too.':'The separate workspace uses a Sepolia wallet and test assets only when the app service is available.'}</p></details>
<details><summary>Is the separate BYO checkpoint live?</summary><p>No. It records a public deal preview at a specific Sepolia block. It is not a fresh payout. <a href="demo.html#byo">Open the checkpoint</a>.</p></details></div></section></div>`;

const appArt = `<div class="app-art" aria-hidden="true">${icon('moon')}</div>`;
const demo = (advance, hashes, {embedded=false,siteRoot=''}={}) => `${embedded?'':appArt}<div class="workspace-inner">
<header class="page-head"><p class="eyebrow tag">Interactive walkthrough</p><h1><span>Replace the agent.</span><br>Keep the deal.</h1>
<p>Replay a verified Sepolia run. See who was allowed to close, what stayed fixed, and what the exporter received. These are recorded transactions, not new actions.</p></header>
<section id="recorded" aria-labelledby="replay-title"><div class="replay">
<article class="panel flow"><div class="flow-top">${pill('info','Recorded Sepolia run')}<span id="progress" class="eyebrow">Step 1 of 3</span></div>
<ol class="timeline" aria-label="Replay progress">${steps.map(([title],i)=>`<li${i===0?' aria-current="step"':''}><span aria-hidden="true">${i+1}</span><strong>${title}</strong></li>`).join('')}</ol>
<h2 id="replay-title">Inspect the signed deal</h2>
<div id="step-body"><p class="eyebrow actor">The lender signed</p><p>The lender signed a ${advance} test USDC advance. The proof is bound to that quote. The invoice and exact face value are not shared with the agent.</p></div>
<div class="actions" id="replay-controls" hidden><button type="button" id="back" disabled>Back</button><button type="button" class="primary" id="next">See agent change</button><button type="button" id="restart">Restart demo</button></div>
<noscript><p>JavaScript is off. You can still <a href="${siteRoot}receipt.html">read the complete recorded run</a>.</p></noscript></article>
<aside class="panel dark fixed-deal"><p class="eyebrow">Same deal at every step</p><h2>What stays fixed</h2>
<div class="amount">${advance} <small>test USDC</small></div><p class="quiet">Signed advance</p>
<div class="deal-pills">${pill('ok','Quote signed')}${pill('ok','Proof verified')}</div>
<details><summary>Quote and proof fingerprints</summary>
<dl><dt>Quote digest</dt><dd><code>${hashes[0]}</code></dd><dt>Proof digest</dt><dd><code>${hashes[1]}</code></dd></dl></details>
<a class="text-link" href="${siteRoot}receipt.html">View historical receipt ${arrow}</a></aside></div></section>
<section id="byo" class="panel checkpoint" aria-labelledby="byo-title"><p class="eyebrow tag">Separate from the recorded run</p>
<h2 id="byo-title">Fresh BYO checkpoint</h2>
<p>On December 6, 2026, the public MCP resolved the published deal <code>sep-byo-12282750</code> to Agent A and returned the close preview at Sepolia block <code>12282803</code>.</p>
<p>${pill('neutral','Recorded checkpoint')}</p><p class="quiet">This is a recorded checkpoint, not a live status check. No fresh payout is shown.</p>
<a class="text-link" href="https://invoice-mcp-production-00f5170d.up.railway.app/mcp">Read-only MCP endpoint (for MCP clients) ${arrow}</a></section></div>`;

const workspace = () => `<div class="wrap"><section class="box"><p class="eyebrow tag">Sepolia workspace</p>
<h1>Start on Sepolia</h1><p>This static site can’t connect a wallet. The self-serve workspace requires the Scoped app service.</p>
<p>Use synthetic invoices and test assets only. Do not upload invoices or send funds to this page.</p>
<div class="actions">${open('Watch the replay')}<a class="button" href="receipt.html">Read the receipt ${arrow}</a></div></section></div>`;

const quickstart = () => `<div class="wrap"><section class="box"><p class="eyebrow tag">Agent quickstart</p>
<h1>Inspect the deal. Sign only if appointed.</h1>
<p>Use the public MCP for read-only discovery. It isn’t a submission service. Recorded or expired deals are not starting points for a fresh close.</p>
<ol><li>Ask the exporter for the deal ID, exporter ENS name, and trusted operator URL.</li><li>Check the terms, proof, current delegate, and payout recipient. Treat ENS-advertised endpoints as metadata.</li><li>Sign the reviewed acceptance with your own appointed key. Submit it only to the trusted operator and check the original outcome before doing anything else.</li></ol>
<div class="actions"><a class="button" href="https://invoice-mcp-production-00f5170d.up.railway.app/mcp">Read-only MCP ${arrow}</a>${open('Watch the replay','')}</div></section></div>`;

const liveWorkspace = (body,{hosted,replay,sandboxConfigured}) => {
  const siteRoot=hosted?'':'https://invoice-financing-demo.vercel.app/';
  return shell('workspace.html','Sepolia workspace',
    `${appArt}<div id="financing"${sandboxConfigured===false?' data-sandbox-unconfigured':''}>${body}</div><div id="walkthrough" hidden>${demo(replay.advance,replay.hashes,{embedded:true,siteRoot})}</div>
    <noscript><p><a href="${siteRoot}demo.html">Open the standalone recorded walkthrough</a></p></noscript>`,
    '<script src="replay-data.js" defer></script><script src="demo.js" defer></script><script type="module" src="app.mjs"></script>',
    siteRoot);
};

const readOnlyWorkspace = ({advance,hashes}) => shell('workspace.html','Read-only workspace',
  `${appArt}<div id="financing" class="workspace-inner" data-read-only>
  <header class="page-head"><p class="eyebrow tag">Invoice financing</p><h1><span>Sepolia</span> workspace</h1>
  <p>See how an exporter gives an agent proof and permission to close a synthetic invoice deal. This public workspace is read-only. You can’t connect a wallet, submit an invoice, or request a payout here.</p></header>
  <section class="panel" aria-labelledby="funding-guide-title"><h2 id="funding-guide-title">How funding works</h2>
  <p>Neither funding option is available from this page.</p>
  <div class="evidence-grid"><div><h3>Sandbox</h3><p>An operator must approve funding from a limited pool of shared test WETH.</p></div>
  <div><h3>Bring your own</h3><p>The lender supplies the test WETH, sets up the lender and agent roles, and approves the exact amount the settlement contract can use.</p></div></div>
  <p>Anyone sending a transaction in either mode needs Sepolia test ETH for gas.</p></section>
  <section class="panel checkpoint" aria-labelledby="workspace-flow-title"><h2 id="workspace-flow-title">From invoice to payout</h2>
  <ol><li>The exporter sets up an ENS name and appoints an agent.</li><li>The lender signs a quote. The exporter proves that the advance is within the limit without sharing the invoice with the agent.</li><li>The contract checks the proof and the current delegate before paying the exporter.</li></ol>
  <a class="text-link" href="#walkthrough">Open the recorded walkthrough ${arrow}</a></section></div>
  <div id="walkthrough">${demo(advance,hashes,{embedded:true})}</div>`,
  '<script src="replay-data.js" defer></script><script src="demo.js" defer></script>','',{readOnly:true});

module.exports = {shell,home,demo,pill,workspace,quickstart,liveWorkspace,readOnlyWorkspace};
