const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const {createOnboardingServer}=require('../public/onboarding-http.cjs');
const {createPublicClient,http,parseAbi}=require('viem');

test('Playwright recovers original funding and appointment transactions from the workspace',async t=>{
  const server=createOnboardingServer({}, {serveWeb:true});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  for(const kind of ['funding','appointment']){
    const page=await browser.newPage();
    const account='0x'+'12'.repeat(20), to='0x'+'34'.repeat(20), data='0x12345678';
    const hash='0x'+'56'.repeat(32), wrong='0x'+'57'.repeat(32), blockHash='0x'+'78'.repeat(32);
    await page.addInitScript(({kind,account,to,data,hash,wrong,blockHash})=>{
      const key='scoped:sepolia:'+kind+'-pending:'+account;
      const reviewed={from:account,to,data,nonce:'0x2',value:'0x0'};
      if(!sessionStorage.seeded){
        localStorage.setItem(key,JSON.stringify({hash:null,reviewed}));
        sessionStorage.seeded='yes';
      }
      window.ethereum={async request({method,params}){
        switch(method){
          case 'eth_chainId':return '0xaa36a7';
          case 'eth_accounts':
          case 'eth_requestAccounts':return [account];
          case 'eth_getTransactionByHash':return {hash:params[0],from:account,to,input:data,value:'0x0',
            nonce:params[0]===wrong?'0x3':'0x2',blockHash};
          case 'eth_getTransactionReceipt':return sessionStorage.mined?
            {transactionHash:hash,from:account,to,blockHash,status:'0x1'}:null;
          default:throw Error('Unexpected wallet call: '+method);
        }
      }};
    },{kind,account,to,data,hash,wrong,blockHash});
    const recover=async value=>{
      await page.getByRole('textbox',{name:'Original transaction hash'}).fill(value);
      await page.getByRole('button',{name:'Verify original wallet transaction'}).click();
    };
    await page.goto(origin);
    await page.getByRole('button',{name:'Connect wallet'}).click();
    await recover(wrong);
    await page.getByText('Transaction does not match the original reviewed step.',{exact:true}).waitFor();
    await recover(hash);
    await page.getByText('Original transaction is pending. Do not resend.',{exact:true}).waitFor();
    await page.reload();
    await page.getByRole('button',{name:'Connect wallet'}).click();
    await page.getByRole('textbox',{name:'Original transaction hash'}).waitFor();
    assert.equal(await page.getByRole('textbox',{name:'Original transaction hash'}).inputValue(),hash);
    await page.evaluate(()=>sessionStorage.mined='yes');
    await recover(hash);
    await page.getByText('Original transaction mined successfully. Recheck funding or appointment state.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    await page.close();
  }
});

test('browser recovers a real WETH funding receipt on a local Sepolia fork',
  {skip:!process.env.INVOICE_RECOVERY_FORK_RPC,timeout:25000},async t=>{
    const rpc=new URL(process.env.INVOICE_RECOVERY_FORK_RPC);
    assert.equal(rpc.protocol,'http:');
    assert.equal(rpc.hostname,'127.0.0.1');
    const client=createPublicClient({transport:http(rpc.href)});
    assert.match(await client.request({method:'web3_clientVersion'}),/anvil/i);
    assert.equal(await client.getChainId(),11155111);
    const snapshot=await client.request({method:'evm_snapshot'});
    t.after(()=>client.request({method:'evm_revert',params:[snapshot]}));
    const [account]=await client.request({method:'eth_accounts'});
    const to='0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14';
    const abi=parseAbi(['function balanceOf(address) view returns (uint256)']);
    const balance=()=>client.readContract({address:to,abi,functionName:'balanceOf',args:[account]});
    const initial=await balance(),value=100000000000000n;
    const server=createOnboardingServer({}, {serveWeb:true});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN??'/snap/bin/chromium',args:['--no-sandbox']});
    t.after(()=>browser.close());
    const page=await browser.newPage();
    let original,sends=0;
    await page.exposeFunction('forkWallet',async({method,params})=>{
      if(method==='eth_accounts'||method==='eth_requestAccounts')return [account];
      if(method==='eth_sendTransaction'){
        sends++;
        assert.equal(params[0].to.toLowerCase(),to.toLowerCase());
        assert.equal(params[0].data,'0xd0e30db0');
        assert.equal(BigInt(params[0].value),value);
        original=await client.request({method,params});
        throw Error('Wallet response lost after submission');
      }
      assert.ok(['eth_chainId','eth_getTransactionCount','eth_getTransactionByHash','eth_getTransactionReceipt'].includes(method));
      return client.request({method,params});
    });
    await page.addInitScript(()=>{window.ethereum={request:window.forkWallet};});
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.getByRole('button',{name:'Connect wallet'}).click();
    const nonce=await client.getTransactionCount({address:account});
    const result=await page.evaluate(async({account,to,nonce,value})=>{
      const {createFundingSubmission}=await import('/submission.mjs');
      const flow=createFundingSubmission({wallet:window.ethereum,storage:localStorage,locks:navigator.locks});
      const context={account,dealId:'fork-recovery',stage:'wrap_weth'};
      try{await flow.send(context,{stage:'wrap_weth',chainId:11155111,from:account,to,data:'0xd0e30db0',
        value,nonce,gas:'60000',maxFeePerGas:'2000000000',maxPriorityFeePerGas:'1000000',
        maxCost:String(BigInt(value)+60000n*2000000000n)});}
      catch(error){return error.message;}
    },{account,to,nonce,value:String(value)});
    assert.match(result,/Wallet outcome unknown/);
    assert.equal(sends,1);
    assert.ok(original);
    await page.reload();
    await page.getByRole('button',{name:'Connect wallet'}).click();
    await page.getByRole('textbox',{name:'Original transaction hash'}).fill(original);
    await page.getByRole('button',{name:'Verify original wallet transaction'}).click();
    await page.getByText('Original transaction mined successfully. Recheck funding or appointment state.').waitFor();
    const receipt=await client.getTransactionReceipt({hash:original});
    assert.equal(receipt.status,'success');
    assert.equal(await balance()-initial,value);
    assert.equal(sends,1);
    t.diagnostic(`Local fork only: ${original}, block ${receipt.blockNumber}, WETH ${to}, balance delta ${value} wei, one send`);
  });
