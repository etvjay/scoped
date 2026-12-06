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
const logo = `<a class="logo" href="index.html" aria-label="Invoice financing website">${icon('mark')}</a>`;
const theme = `<button type="button" id="theme" class="icon-button" aria-label="Light theme" aria-pressed="false" hidden>${icon('moon')}</button>`;
const nav = (page,href,label,symbol) => `<a href="${href}"${page===href?' aria-current="page"':''}>${symbol?icon(symbol):''}<span>${label}</span></a>`;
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
const footer = `<footer class="footer"><svg class="footer-lines" aria-hidden="true" viewBox="0 0 1280 250" preserveAspectRatio="xMidYMin slice">${curves(23,9)}</svg><div class="footer-content">${logo}<p class="footer-title"><span>Replace the agent.</span> Keep the deal.</p><div class="actions">${open('Replay the run')}<a class="button" href="receipt.html">Read the receipt ${arrow}</a></div><div class="foot-base"><p>Recorded evidence. No wallet or transactions.</p><div><span>Ethereum Sepolia</span><span>Synthetic invoices</span><span>Not for real funds</span></div></div></div></footer>`;

function shell(page,title,body,script='') {
  const inApp = page === 'demo.html';
  const chrome = inApp ? `<aside class="sidebar"><div class="brand-row">${logo}<p><strong>Invoice financing</strong><small>Sepolia demo</small></p><button type="button" id="sidebar-toggle" class="icon-button" aria-label="Collapse sidebar" aria-controls="app-nav" aria-expanded="true" hidden>${icon('layout')}</button></div>
  <nav id="app-nav" aria-label="Demo navigation"><p class="eyebrow">Replay</p>${nav(page,'demo.html','Walkthrough','deal')}${nav(page,'#byo','Fresh BYO checkpoint','rotate')}<p class="eyebrow">Learn</p>${nav(page,'receipt.html','Receipt','receipt')}<a class="website" href="index.html">Website ${icon('arrow')}</a></nav></aside>` :
    `<header class="nav-wrap"><nav class="nav-pill" aria-label="Main navigation">${logo}<a class="wide-nav" href="index.html#walkthrough">How it works</a>${nav(page,'receipt.html','Receipt')}${theme}${open('Open demo','nav-cta')}</nav></header>`;
  return `<!doctype html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'">
<meta name="description" content="See how agents inspect a private synthetic invoice deal on Sepolia.">
<title>${title} | Invoice financing demo</title><script src="theme.js"></script>
<link rel="icon" href="favicon.svg"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="site.css">
<script src="site.js" defer></script>${script}</head><body class="${inApp?'app':'site'}">
<a class="skip" href="#main">Skip to content</a>${chrome}
<main id="main" tabindex="-1"${inApp?' class="workspace"':''}>${inApp?`<div class="app-bar">${theme}${pill('neutral','Recorded · no wallet')}</div>`:''}${body}</main>
${inApp?'':footer}<button type="button" id="calm" class="calm" aria-pressed="false" hidden><span aria-hidden="true"></span>Calm water</button></body></html>`;
}

const home = advance => `<div class="wrap">
<section class="hero-frame" aria-labelledby="home-title"><div class="hero-card">${scene}
<div class="hero-text"><p class="glass">${icon('eth')} Ethereum Sepolia <span>·</span> Recorded demo</p>
<h1 id="home-title"><span>Preview an advance.</span> Keep the invoice private.</h1>
<p>The agent sees the signed advance and proof that it’s no more than 80% of the invoice’s face value, without seeing the invoice or that value.</p></div>
<section class="hero-proof" aria-labelledby="public-title">
<p class="eyebrow">What the agent sees</p><h2 id="public-title">Read the deal.<br>Not the invoice.</h2>
<div class="amount">${advance} <small>test USDC</small></div><p class="quiet">Signed advance in the historical run</p>
<dl class="facts"><div><dt>Lender quote</dt><dd>${pill('ok','Signed')}</dd></div><div><dt>Proof of the 80% cap</dt><dd>${pill('ok','Verified')}</dd></div><div><dt>Invoice and face value</dt><dd>${pill('neutral','Not shared')}</dd></div></dl>
<p class="quiet">No wallet needed. No transactions are sent.</p>
${open('Replay the run')}<a class="button" href="receipt.html">See the receipt ${arrow}</a></section>
<div class="scene-receipts" aria-label="Recorded evidence">${['Delegate changed','Old agent denied','Replacement paid'].map((label,i)=>`<a href="receipt.html#event-${i+1}">${pill(['info','warning','ok'][i],label)}</a>`).join('')}</div></div>
<div class="hero-row" id="walkthrough"><div class="bento intro"><p class="eyebrow">The walkthrough</p><h2>One deal.<br><span>Three steps.</span></h2></div>
${steps.map(([title,desc,symbol],i)=>`<a class="bento tile" href="${i===2?'receipt.html':'demo.html'}">${arrow}<span class="tile-art">${icon(symbol)}</span><strong>${title}</strong><small>${desc}</small></a>`).join('')}</div>
<div class="runs-on"><span class="eyebrow">Recorded on</span>${icon('eth')} <strong>Ethereum Sepolia</strong><span>·</span><span>Synthetic invoices. No real credit.</span></div></section>
<section class="box"><p class="eyebrow tag">The trust boundary</p><div class="section-head"><h2>Replace the agent.<br><span>Keep the deal.</span></h2><p>The exporter controls who can act. A different signer does not get to change the lender’s terms.</p></div>
<div class="evidence-grid"><article class="panel">${icon('deal','disc')}<h3>Private by design</h3><p>The issuer attests to a synthetic invoice. The agent receives neither the invoice nor its exact face value.</p></article>
<article class="panel">${icon('rotate','disc')}<h3>Authority can change</h3><p>The exporter replaces an agent. The signed quote and the proof bound to it stay fixed.</p></article>
<article class="panel dark">${icon('receipt','disc')}<h3>The receipt shows both results</h3><p>The old agent was denied with no payout. The replacement closed the same deal.</p><a href="receipt.html">Inspect the evidence ${arrow}</a></article></div></section>
<section class="box"><p class="eyebrow tag">Good to know</p><div class="section-head"><h2>What the demo proves.</h2></div><div class="faq">
<details><summary>What does the 80% proof cover?</summary><p>It proves the signed advance is at most 80% of the issuer-attested synthetic invoice face value. It does not authenticate a real invoice or set a lender-configurable limit.</p></details>
<details><summary>Can I make a transaction here?</summary><p>No. This is a replay. Nothing connects to a wallet, sends a transaction, or moves funds.</p></details>
<details><summary>Is the separate BYO checkpoint live?</summary><p>No. It records a public deal preview at a specific Sepolia block. It is not a fresh payout. <a href="demo.html#byo">Open the checkpoint</a>.</p></details></div></section></div>`;

const demo = (advance, hashes) => `<div class="app-art" aria-hidden="true">${icon('moon')}</div><div class="workspace-inner">
<header class="page-head"><p class="eyebrow tag">Interactive walkthrough</p><h1><span>Replace the agent.</span><br>Keep the deal.</h1>
<p>Replay a verified Sepolia run. See who was allowed to close, what stayed fixed, and what the exporter received. These are recorded transactions, not new actions.</p></header>
<section id="recorded" aria-labelledby="replay-title"><div class="replay">
<article class="panel flow"><div class="flow-top">${pill('info','Recorded Sepolia run')}<span id="progress" class="eyebrow">Step 1 of 3</span></div>
<ol class="timeline" aria-label="Replay progress">${steps.map(([title],i)=>`<li${i===0?' aria-current="step"':''}><span aria-hidden="true">${i+1}</span><strong>${title}</strong></li>`).join('')}</ol>
<h2 id="replay-title">Inspect the signed deal</h2>
<div id="step-body"><p class="eyebrow actor">The lender signed</p><p>The lender signed a ${advance} test USDC advance. The proof is bound to that quote. The invoice and exact face value are not shared with the agent.</p></div>
<div class="actions" id="replay-controls" hidden><button type="button" id="back" disabled>Back</button><button type="button" class="primary" id="next">See agent change</button><button type="button" id="restart">Restart demo</button></div>
<noscript><p>JavaScript is off. You can still <a href="receipt.html">read the complete recorded run</a>.</p></noscript></article>
<aside class="panel dark fixed-deal"><p class="eyebrow">Same deal at every step</p><h2>What stays fixed</h2>
<div class="amount">${advance} <small>test USDC</small></div><p class="quiet">Signed advance</p>
<div class="deal-pills">${pill('ok','Quote signed')}${pill('ok','Proof verified')}</div>
<details><summary>Quote and proof fingerprints</summary>
<dl><dt>Quote digest</dt><dd><code>${hashes[0]}</code></dd><dt>Proof digest</dt><dd><code>${hashes[1]}</code></dd></dl></details>
<a class="text-link" href="receipt.html">View historical receipt ${arrow}</a></aside></div></section>
<section id="byo" class="panel checkpoint" aria-labelledby="byo-title"><p class="eyebrow tag">Separate from the recorded run</p>
<h2 id="byo-title">Fresh BYO checkpoint</h2>
<p>On December 6, 2026, the public MCP resolved the published deal <code>sep-byo-12282750</code> to Agent A and returned the close preview at Sepolia block <code>12282803</code>.</p>
<p>${pill('neutral','Recorded checkpoint')}</p><p class="quiet">This is a recorded checkpoint, not a live status check. No fresh payout is shown.</p>
<a class="text-link" href="https://invoice-mcp-production-00f5170d.up.railway.app/mcp">Read-only MCP endpoint (for MCP clients) ${arrow}</a></section></div>`;

module.exports = {shell,home,demo,pill};
