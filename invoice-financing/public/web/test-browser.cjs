// Loopback fixture. No RPC, external writes, or real wallet credentials.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {privateKeyToAccount,generatePrivateKey}=require('viem/accounts');
const {recoverTypedDataAddress}=require('viem');
const {onboardingData}=require('../onboarding.cjs');
const {createOnboardingServer}=require('../onboarding-http.cjs');
const {planGovernedMint}=require('../governed-provision.cjs');
const {planDiscoveryRecords}=require('../discovery-plan.cjs');
const {createDemoIssuer}=require('../credential.cjs');

async function main(){
  const executable=process.env.CHROMIUM_BIN;
  if(!executable)throw Error('Set CHROMIUM_BIN to a Chromium executable');
  const proofDir=process.env.INVOICE_PROOF_DIR;
  const issuer=proofDir&&await createDemoIssuer(Buffer.alloc(32,12));
  const asset='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
  const credential=issuer?Object.fromEntries(Object.entries(issuer.issue({business:52219n,asset,face:1250000n}))
    .map(([key,value])=>[key,String(value)])):{invoiceId:'95138',business:'52219',face:'1250000',asset,s:'803214837'};
  const account=privateKeyToAccount(generatePrivateKey()),hash='0x'+'56'.repeat(32),calls=[];
  const byo={lenderOwner:'0x'+'44'.repeat(20),lenderAgent:'0x'+'11'.repeat(20),broadcaster:'0x'+'22'.repeat(20),recovery:'0x'+'33'.repeat(20)};
  let settled=false, paired=false;
  const mint=await planGovernedMint({chainId:11155111,exporter:account.address,...byo});
  const {pairingId}=mint.expected;
  const mintHash='0x'+'78'.repeat(32);
  let minted=false;
  const deploymentHash='0x'+'67'.repeat(32);
  const settlement='0x'+'33'.repeat(20),quoteDigest='0x'+'aa'.repeat(32);
  let reviewedTerms,attached=0,appointmentChecks=0;
  const appointmentResolver='0x'+'66'.repeat(20),appointmentHash='0x'+'bc'.repeat(32);
  const [appointmentStep]=planDiscoveryRecords({chainId:11155111,owner:account.address,
    signer:account.address,resolver:appointmentResolver,name:'fixture.invoice-financing-sandbox.eth',
    type:'exporter',agentName:'independent-agent.eth'});
  const reviewedAppointment={...appointmentStep,value:'0',nonce:7,gas:'150000',
    maxFeePerGas:'2000000000',maxPriorityFeePerGas:'1000000',maxCost:'300000000000000'};
  let attachedId,previewChecks=0,resultChecks=0,fundingSent=false;
  const sandboxDealId='sep-sandbox-fixture';
  const governedFixture='0x'+'55'.repeat(20),MAX_INPUT_FIXTURE=100000000000000n,fundingHash='0x'+'9a'.repeat(32);
  const verify=async ({request,signature})=>assert.equal(
    await recoverTypedDataAddress({...onboardingData(request),signature}),account.address);
  const server=createOnboardingServer({
    async next(input){
      await verify(input);calls.push('next');
      if(settled)return {state:'registered'};
      return {state:'wallet_review',previewId:7,step:{
        stage:'deploy_exporter_registry',chainId:11155111,from:account.address,
        to:'0xDa70306C98E97eCe36F997a21368e53298572991',data:'0x12345678',
        value:'0',nonce:7,gas:'100000',maxFeePerGas:'100000000',maxPriorityFeePerGas:'1000000',maxCost:'10000000000000'
      }};
    },
    async record(input){
      await verify(input);assert.equal(input.previewId,7);assert.equal(input.hash,hash);
      calls.push('receipt');
      return {state:settled?'success':'pending',hash};
    }
  },{serveWeb:true,proofDir,participant:async(req,res)=>{
    const chunks=[];
    for await(const chunk of req)chunks.push(chunk);
    const {authorization,mode,hash:original,...roles}=JSON.parse(Buffer.concat(chunks));
    await verify({...authorization,request:{...authorization.request,deadline:BigInt(authorization.request.deadline)}});
    if(req.url==='/participant/issue'){
      assert.deepEqual(roles,{pairingId,face:'1250000'});
      assert.equal(mode,undefined);
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({result:{credential}}));
    }
    if(req.url==='/participant/quote'){
      assert.equal(roles.pairingId,pairingId);
      assert.equal(roles.terms.advance,'1000000');
      assert.equal(roles.terms.recipient,account.address);
      reviewedTerms=roles.terms;
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({result:{typed:{domain:{chainId:11155111,verifyingContract:settlement},
        message:reviewedTerms},quoteDigest,market:{amountOut:'4600000'}}}));
    }
    if(req.url==='/participant/attach'){
      attached++;
      attachedId=roles.dealId;
      assert.deepEqual(Object.keys(roles).sort(),['dealId','lenderSignature','pairingId','proof','terms']);
      assert.deepEqual(roles.terms,reviewedTerms);
      assert.deepEqual(Object.keys(roles.proof).sort(),['a','b','c','signals']);
      if(proofDir)assert.deepEqual(roles.proof.signals.slice(2,7),
        [credential.issuerX,credential.issuerY,'52219',String(BigInt(asset)),'1000000']);
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({result:{dealId:roles.dealId,quoteDigest}}));
    }
    if(req.url==='/participant/funding'){
      assert.ok([sandboxDealId,attachedId].includes(roles.dealId));
      const result=roles.dealId===sandboxDealId?{state:'sandbox_exhausted',mode:'sandbox',blockNumber:'42'}:
        fundingSent?{state:'ready',mode:'byo',blockNumber:'44'}:
        {state:'transfer_required',mode:'byo',blockNumber:'43',step:{
          stage:'transfer_weth',chainId:11155111,from:byo.lenderOwner,
          to:'0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14',value:'0',
          data:'0xa9059cbb'+'0'.repeat(24)+governedFixture.slice(2)+MAX_INPUT_FIXTURE.toString(16).padStart(64,'0'),
          nonce:7,gas:'60000',maxFeePerGas:'100000000',maxPriorityFeePerGas:'1000000',
          maxCost:String(60000n*100000000n)}};
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({result}));
    }
    if(req.url==='/participant/close-preview'||req.url==='/participant/close-result'){
      assert.deepEqual(roles,{dealId:attachedId});
      const preview=req.url==='/participant/close-preview';
      if(preview&&++previewChecks===2){
        res.writeHead(409,{'Content-Type':'application/json'});
        return res.end(JSON.stringify({error:'authority_changed'}));
      }
      const result=preview?{dealId:attachedId,blockNumber:'42',funding:'not_ready',signer:account.address}:
        ++resultChecks===1?{state:'denied',hash,bloxStatus:6,internalId:'5',blockNumber:'43'}:
        {state:'confirmed',hash,bloxStatus:5,internalId:'6',blockNumber:'44',payout:'1000000'};
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({result}));
    }
    if(req.url==='/participant/appointment'){
      assert.deepEqual(roles,{agentName:'independent-agent.eth'});
      appointmentChecks++;
      const identity={agent:roles.agentName,signer:account.address};
      if(appointmentChecks===3){
        res.writeHead(422,{'Content-Type':'application/json'});
        return res.end(JSON.stringify({error:'Participant action could not be verified'}));
      }
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({result:appointmentChecks===1?
        {state:'wallet_review',...identity,step:reviewedAppointment}:
        {state:'appointed',...identity,endpoint:'https://example.com/mcp',blockNumber:'42'}}));
    }
    if(mode==='sandbox'){
      assert.deepEqual(roles,{});
      res.writeHead(409,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({error:'Sandbox pairing is disabled'}));
    }
    assert.equal(mode,'byo');
    assert.deepEqual(roles,byo);
    res.writeHead(200,{'Content-Type':'application/json'});
    if(req.url==='/participant/mint'){
      assert.equal(original,mintHash);
      return res.end(JSON.stringify({result:{state:minted?'minted':'pending',hash:mintHash,pairingId}}));
    }
    if(req.url==='/participant/settlement'){
      assert.equal(original,deploymentHash);
      return res.end(JSON.stringify({result:{state:paired?'paired':'pending',hash:deploymentHash,pairingId,
        ...(paired&&{settlement})}}));
    }
    assert.equal(req.url,'/participant/pair');
    if(!minted)return res.end(JSON.stringify({result:{state:'wallet_review',pairingId,step:{
      ...mint,value:'0',nonce:7,gas:'100000000',maxFeePerGas:'20000000',
      maxPriorityFeePerGas:'1000000',maxCost:'2000000000000000'
    }}},(_,x)=>typeof x==='bigint'?String(x):x));
    return res.end(JSON.stringify({result:{state:'wallet_review',pairingId,step:{
      stage:'deploy_settlement',chainId:11155111,from:account.address,data:'0x6080604052348015',
      value:'0',nonce:7,gas:'2000000',maxFeePerGas:'100000000',maxPriorityFeePerGas:'1000000',maxCost:'200000000000000',
      expected:{namespace:{exporterOwner:account.address},config:{payout:account.address}}
    }}}));
  }});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const browser=spawn(executable,['--headless','--no-sandbox','--remote-debugging-port=0','about:blank'],{stdio:['ignore','ignore','pipe']});
  let ws;
  try{
    const endpoint=await new Promise((resolve,reject)=>{
      let output='';
      browser.stderr.on('data',data=>{
        output=(output+data).slice(-8192);
        const match=output.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+)/);
        if(match)resolve(match[1].replace('ws:','http:'));
      });
      browser.once('error',reject);
      browser.once('exit',code=>reject(Error(`Chromium exited with ${code}`)));
    });
    const tabs=await (await fetch(endpoint+'/json/list')).json();
    ws=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
    await once(ws,'open');
    let id=0;
    const pending=new Map();
    ws.onmessage=({data})=>{
      const message=JSON.parse(data);
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    };
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const next=++id;
      pending.set(next,({error,result})=>error?reject(Error(error.message)):resolve(result));
      ws.send(JSON.stringify({id:next,method,params}));
    });
    const evalJs=async expression=>{
      const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      assert.ok(!result.exceptionDetails,result.exceptionDetails?.exception?.description);
      return result.result.value;
    };
    const wait=async (expression,timeout=2400)=>{
      const deadline=Date.now()+timeout;
      do{if(await evalJs(expression))return;await delay(40);}while(Date.now()<deadline);
      throw Error(`Browser state not reached: ${expression}`);
    };
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
      window.walletCalls=[];
      let chain='0x1',connected=${JSON.stringify(account.address)};
      const listeners={};
      const mined={};
      const blockHash='0x'+'15'.repeat(32);
      window.switchFixtureWallet=next=>{connected=next;listeners.accountsChanged?.([next]);};
      window.ethereum={on:(event,handler)=>{listeners[event]=handler;},request:async({method,params})=>{
        walletCalls.push(method);
        if(method==='eth_chainId')return chain;
        if(method==='wallet_switchEthereumChain'){chain=params[0].chainId;return null;}
        if(method==='eth_getTransactionCount')return '0x7';
        if(['eth_accounts','eth_requestAccounts'].includes(method))return [connected];
        if(method==='eth_getTransactionByHash')return mined[params[0]]??null;
        if(method==='eth_getTransactionReceipt'){
          const tx=mined[params[0]];
          return tx?{transactionHash:tx.hash,from:tx.from,to:tx.to,blockHash,status:'0x1'}:null;
        }
        if(method==='eth_signTypedData_v4')return new Promise(resolve=>{window.typed=JSON.parse(params[1]);window.finish=resolve;});
        if(method==='eth_sendTransaction'){
          window.transaction=params[0];
          if(params[0].data.startsWith('0x38c1cb58'))return ${JSON.stringify(mintHash)};
          if(params[0].data.startsWith('0xa9059cbb')||params[0].data.startsWith('0xc7279f88')){
            const hash=params[0].data.startsWith('0xa9059cbb')?${JSON.stringify(fundingHash)}:${JSON.stringify(appointmentHash)};
            mined[hash]={...params[0],hash,input:params[0].data,blockHash,chainId:chain};
            throw Error('Wallet transport lost the response after sending');
          }
          return params[0].to?${JSON.stringify(hash)}:${JSON.stringify(deploymentHash)};
        }
        throw Error(method);
      }};
    })()`});
    const route=`http://127.0.0.1:${server.address().port}/`;
    async function enter(mode){
      await send('Page.navigate',{url:route});
      await wait(`document.readyState==='complete' && !!document.querySelector('#connect') && !!window.ethereum`);
      await evalJs(`document.querySelector('#connect').click()`);
      await wait(`!document.querySelector('#switch').hidden`);
      assert.equal(await evalJs(`document.querySelector('#modes').disabled && document.querySelector('#close').hidden`),true);
      await evalJs(`document.querySelector('#switch').click()`);
      await wait(`!document.querySelector('#modes').disabled`);
      await evalJs(`document.querySelector('[value=${mode}]').click();document.querySelector('#exporter-label').value='fixture';document.querySelector('#review').click()`);
      await wait(`!!window.typed`);
      await evalJs(`window.finish(${JSON.stringify(await account.signTypedData(await evalJs('window.typed')))})`);
    }
    await enter('sandbox');
    await wait(`!document.querySelector('#submit-step').hidden`);
    assert.equal(await evalJs(`walletCalls.includes('eth_sendTransaction')`),false);
    await evalJs(`document.querySelector('#submit-step').click()`);
    await wait(`document.querySelector('#resume-hash').value===${JSON.stringify(hash)}`);
    assert.equal(await evalJs('window.transaction.nonce'),'0x7');
    await evalJs(`document.querySelector('#resume').click()`);
    await wait(`document.querySelector('#onboarding-status').textContent.includes('pending')`);
    await enter('byo');
    await wait(`document.querySelector('#resume-hash').value===${JSON.stringify(hash)}`);
    assert.equal(await evalJs(`walletCalls.includes('eth_sendTransaction')`),false);
    settled=true;
    await evalJs(`document.querySelector('#resume').click()`);
    await wait(`document.querySelector('#onboarding-status').textContent.includes('Transaction verified')`);
    await evalJs(`document.querySelector('#review').click()`);
    await wait(`document.querySelector('#onboarding-status').textContent.includes('Exporter name registered')`);
    assert.deepEqual(calls,['next','receipt','receipt','next']);
    await wait(`document.querySelector('#pairing')?.hidden===false`);
    await evalJs(`document.querySelector('[value=sandbox]').click();document.querySelector('#review-pairing').click()`);
    await wait(`document.querySelector('#pairing-status').textContent.includes('Bring your own')`);
    await evalJs(`document.querySelector('[value=byo]').click();
      for(const input of document.querySelectorAll('#byo-roles input'))input.value=(${JSON.stringify(byo)})[input.name];
      document.querySelector('#review-pairing').click()`);
    await wait(`document.querySelector('#pairing-step').textContent.includes('mint_governed')`);
    assert.equal(await evalJs(`walletCalls.includes('eth_sendTransaction')`),false);
    assert.equal(await evalJs(`document.querySelector('#submit-mint').hidden`),true);
    await evalJs(`switchFixtureWallet(${JSON.stringify(byo.lenderOwner)})`);
    await wait(`document.querySelector('#submit-mint')?.hidden===false`);
    await evalJs(`document.querySelector('#submit-mint').click()`);
    await wait(`document.querySelector('#mint-hash').value===${JSON.stringify(mintHash)}`);
    assert.equal(await evalJs(`window.transaction.from===${JSON.stringify(byo.lenderOwner)} &&
      window.transaction.data.startsWith('0x38c1cb58') && window.transaction.value==='0x0'`),true);
    await enter('byo');
    await wait(`!document.querySelector('#pairing').hidden`);
    await evalJs(`for(const input of document.querySelectorAll('#byo-roles input'))input.value=(${JSON.stringify(byo)})[input.name];
      document.querySelector('#review-pairing').click()`);
    await wait(`document.querySelector('#mint-hash')?.value===${JSON.stringify(mintHash)}`);
    await evalJs(`document.querySelector('#check-mint').click()`);
    await wait(`document.querySelector('#pairing-status').textContent.includes('pending')`);
    await enter('byo');
    await wait(`!document.querySelector('#pairing').hidden`);
    await evalJs(`for(const input of document.querySelectorAll('#byo-roles input'))input.value=(${JSON.stringify(byo)})[input.name];
      document.querySelector('#review-pairing').click()`);
    await wait(`document.querySelector('#mint-hash')?.value===${JSON.stringify(mintHash)}`);
    assert.equal(await evalJs(`document.querySelector('#submit-mint').hidden && !walletCalls.includes('eth_sendTransaction')`),true);
    minted=true;
    await evalJs(`document.querySelector('#check-mint').click()`);
    await wait(`document.querySelector('#pairing-status').textContent.includes('Mint verified')`);
    await evalJs(`document.querySelector('#review-pairing').click()`);
    await wait(`document.querySelector('#pairing-step').textContent.includes('deploy_settlement')`);
    await wait(`document.querySelector('#submit-settlement')?.hidden===false`);
    assert.equal(await evalJs(`walletCalls.includes('eth_sendTransaction')`),false);
    await evalJs(`document.querySelector('#submit-settlement').click()`);
    await wait(`document.querySelector('#settlement-hash').value===${JSON.stringify(deploymentHash)}`);
    assert.equal(await evalJs(`!('to' in window.transaction) && window.transaction.value==='0x0'`),true);
    await evalJs(`document.querySelector('#check-settlement').click()`);
    await wait(`document.querySelector('#pairing-status').textContent.includes('pending')`);
    await enter('byo');
    await wait(`!document.querySelector('#pairing').hidden`);
    await evalJs(`for(const input of document.querySelectorAll('#byo-roles input'))input.value=(${JSON.stringify(byo)})[input.name];
      document.querySelector('#review-pairing').click()`);
    await wait(`document.querySelector('#settlement-hash').value===${JSON.stringify(deploymentHash)}`);
    assert.equal(await evalJs(`document.querySelector('#submit-settlement').hidden && !walletCalls.includes('eth_sendTransaction')`),true);
    paired=true;
    await evalJs(`document.querySelector('#check-settlement').click()`);
    await wait(`document.querySelector('#invoice')?.hidden===false`);
    await evalJs(`document.querySelector('#invoice-face').value='1.25';document.querySelector('#issue-invoice').click()`);
    await wait(`document.querySelector('#invoice-copy').textContent.includes('1.25 test USDC')`);
    assert.equal(await evalJs(`document.body.textContent.includes('803214837') || JSON.stringify(localStorage).includes('803214837')`),false);
    await evalJs(`window.print=()=>{window.printed=true;};document.querySelector('#print-invoice').click()`);
    assert.equal(await evalJs('window.printed'),true);
    await evalJs(`URL.createObjectURL=blob=>{window.privateDownload=blob.text();return 'blob:fixture';};
      HTMLAnchorElement.prototype.click=function(){window.downloadName=this.download;};
      document.querySelector('#download-credential')?.click()`);
    assert.deepEqual(await evalJs(`window.privateDownload?.then(text=>({
      name:window.downloadName, keys:Object.keys(JSON.parse(text).result),
      face:JSON.parse(text).result.credential.face
    }))`),{name:'credential.json',keys:['credential'],face:'1250000'});
    await send('Emulation.setEmulatedMedia',{media:'print'});
    assert.equal(await evalJs(`getComputedStyle(document.querySelector('#invoice-copy')).display!=='none' &&
      getComputedStyle(document.querySelector('#pairing')).display==='none' &&
      getComputedStyle(document.querySelector('#invoice-form')).display==='none'`),true);
    await send('Emulation.setEmulatedMedia',{media:''});
    await wait(`document.querySelector('#quote')?.hidden===false`);
    await evalJs(`document.querySelector('#quote-advance').value='1';document.querySelector('#review-quote').click()`);
    await wait(`document.querySelector('#quote-view').textContent.includes(${JSON.stringify(quoteDigest)})`);
    await evalJs(`document.querySelector('#download-quote').click()`);
    assert.deepEqual(await evalJs(`window.privateDownload.then(text=>({
      name:window.downloadName,digest:JSON.parse(text).result.quoteDigest,hasCredential:text.includes('803214837')
    }))`),{name:'quote.json',digest:quoteDigest,hasCredential:false});
    await evalJs(`window.setProof=(withWitness)=>{
      const add=(selector,value)=>{
        const data=new DataTransfer();data.items.add(new File([JSON.stringify(value)],'fixture.json'));
        document.querySelector(selector).files=data.files;
      };
      add('#proof-file',{a:['1','2'],b:[['3','4'],['5','6']],c:['7','8'],signals:Array(9).fill('9'),
        ...(withWitness&&{witness:'private'})});
      add('#lender-signature',{v:27,r:'0x'+'11'.repeat(32),s:'0x'+'22'.repeat(32)});
      document.querySelector('#attach-proof').click();
    };window.setProof(true)`);
    await wait(`document.querySelector('#quote-status').textContent.includes('public proof.json')`);
    assert.equal(attached,0);
    if(proofDir){
      await evalJs(`document.querySelector('#generate-proof').click()`);
      await wait(`/Local proof ready|Could not generate a proof/.test(document.querySelector('#quote-status').textContent)`,20000);
      assert.match(await evalJs(`document.querySelector('#quote-status').textContent`),/Local proof ready/);
      assert.equal(await evalJs(`document.querySelector('#proof-file').files.length`),0);
      await evalJs(`document.querySelector('#attach-proof').click()`);
    }else await evalJs('window.setProof(false)');
    await wait(`document.querySelector('#quote-status').textContent.includes('Proof verified')`);
    assert.equal(attached,1);
    await evalJs(`window.privateDownload=undefined;document.querySelector('#download-agent-handoff')?.click()`);
    assert.deepEqual(await evalJs(`window.privateDownload?.then(JSON.parse)`),{
      chainId:11155111,dealId:attachedId,exporterName:'fixture.invoice-financing-sandbox.eth',settlement,quoteDigest
    });
    await wait(`document.querySelector('#appointment')?.hidden===false`);
    await evalJs(`document.querySelector('#agent-name').value='independent-agent.eth';document.querySelector('#review-appointment').click()`);
    await wait(`document.querySelector('#appointment-view').textContent.includes('set_agent_pointer')`);
    assert.equal(await evalJs(`document.querySelector('#submit-appointment')?.hidden`),false);
    await evalJs(`document.querySelector('#submit-appointment').click()`);
    await wait(`document.querySelector('#appointment-status').textContent.includes('outcome unknown')`);
    assert.equal(await evalJs(`window.transaction.to===${JSON.stringify(appointmentResolver)} &&
      window.transaction.data.startsWith('0xc7279f88') && window.transaction.value==='0x0' &&
      window.transaction.from===${JSON.stringify(account.address)}`),true);
    await evalJs(`document.querySelector('#wallet-recovery-hash').value=${JSON.stringify(appointmentHash)};
      document.querySelector('#wallet-recovery-form button').click()`);
    await wait(`document.querySelector('#wallet-recovery-status').textContent.includes('mined successfully')`);
    await evalJs(`document.querySelector('#review-appointment').click()`);
    await wait(`document.querySelector('#appointment-status').textContent.includes('Appointment verified')`);
    assert.equal(await evalJs(`document.querySelector('#appointment-view').textContent.includes('https://example.com/mcp') &&
      !document.querySelector('#appointment-view a') &&
      walletCalls.filter(m=>m==='eth_sendTransaction').length===1`),true);
    assert.equal(await evalJs(`localStorage.getItem('scoped:sepolia:appointment-pending:'+${JSON.stringify(account.address)})===null`),true);
    await evalJs(`document.querySelector('#review-appointment').click()`);
    await wait(`document.querySelector('#appointment-status').textContent.includes('could not be verified')`);
    assert.equal(await evalJs(`document.querySelector('#appointment-view').hidden`),true);
    await wait(`document.querySelector('#close-deal-id')?.value===${JSON.stringify(attachedId)}`);
    await evalJs(`document.querySelector('#close-deal-id').value=${JSON.stringify(sandboxDealId)};document.querySelector('#review-funding')?.click()`);
    await wait(`document.querySelector('#close-status').textContent.includes('Sandbox capacity exhausted')`);
    await evalJs(`document.querySelector('#close-deal-id').value=${JSON.stringify(attachedId)};document.querySelector('#review-funding').click()`);
    await wait(`document.querySelector('#close-view').textContent.includes('transfer_required')`);
    assert.equal(await evalJs(`walletCalls.filter(m=>m==='eth_sendTransaction').length`),1);
    assert.equal(await evalJs(`document.querySelector('#submit-funding')?.hidden`),true);
    await evalJs(`switchFixtureWallet(${JSON.stringify(byo.lenderOwner)})`);
    await wait(`document.querySelector('#submit-funding')?.hidden===false`);
    await evalJs(`document.querySelector('#submit-funding').click()`);
    await wait(`document.querySelector('#funding-status').textContent.includes('original')`);
    assert.equal(await evalJs(`window.transaction.from===${JSON.stringify(byo.lenderOwner)} &&
      window.transaction.to==='0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14' &&
      window.transaction.data.startsWith('0xa9059cbb') && window.transaction.value==='0x0'`),true);
    await evalJs(`document.querySelector('#wallet-recovery-hash').value=${JSON.stringify(fundingHash)};
      document.querySelector('#wallet-recovery-form button').click()`);
    await wait(`document.querySelector('#wallet-recovery-status').textContent.includes('mined successfully')`);
    fundingSent=true;
    await enter('byo');
    await wait(`!document.querySelector('#close').hidden`);
    await evalJs(`document.querySelector('#close-deal-id').value=${JSON.stringify(attachedId)};document.querySelector('#review-funding').click()`);
    await wait(`document.querySelector('#close-status').textContent.includes('Funding is ready')`);
    assert.equal(await evalJs(`localStorage.getItem('scoped:sepolia:funding-pending:'+${JSON.stringify(byo.lenderOwner)})===null`),true);
    await evalJs(`document.querySelector('#preview-close').click()`);
    await wait(`document.querySelector('#close-status').textContent.includes('Funding is not ready')`);
    await evalJs(`document.querySelector('#preview-close').click()`);
    await wait(`document.querySelector('#close-status').textContent.includes('authority changed')`);
    assert.equal(await evalJs(`document.querySelector('#close-view').hidden`),true);
    await evalJs(`document.querySelector('#check-close').click()`);
    await wait(`document.querySelector('#close-status').textContent.includes('denied')`);
    assert.match(await evalJs(`document.querySelector('#close-view').textContent`),/bloxStatus": 6/);
    await enter('byo');
    await wait(`document.querySelector('#close')?.hidden===false`);
    await evalJs(`document.querySelector('#close-deal-id').value=${JSON.stringify(attachedId)};document.querySelector('#check-close').click()`);
    await wait(`document.querySelector('#close-status').textContent.includes('Payout verified')`);
    assert.match(await evalJs(`document.querySelector('#close-view').textContent`),/payout": "1000000"/);
    assert.equal(await evalJs(`walletCalls.filter(m=>m==='eth_sendTransaction').length`),0);
    await evalJs(`document.querySelector('[value=sandbox]').click()`);
    assert.equal(await evalJs(`document.querySelector('#pairing-step').hidden`),true);
    assert.equal(await evalJs(`document.querySelector('#invoice').hidden && !document.querySelector('#invoice-copy').textContent`),true);
    console.log('Chromium: wrong-network gate, explicit proxy, separate lender mint, and settlement sends with original-hash reload recovery, sandbox capacity and BYO funding reviews, private invoice print and export, proof-only attachment, appointment recheck, stale authority, denied and paid close fixtures, and deal-ID recovery.');
  }finally{ws?.close();browser.kill();server.close();}
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
