// Loopback fixture. No RPC, external writes, or real wallet credentials.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {privateKeyToAccount,generatePrivateKey}=require('viem/accounts');
const {recoverTypedDataAddress}=require('viem');
const {onboardingData}=require('../onboarding.cjs');
const {createOnboardingServer}=require('../onboarding-http.cjs');

async function main(){
  const executable=process.env.CHROMIUM_BIN;
  if(!executable)throw Error('Set CHROMIUM_BIN to a Chromium executable');
  const account=privateKeyToAccount(generatePrivateKey()),hash='0x'+'56'.repeat(32),calls=[];
  let settled=false;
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
  },{serveWeb:true});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const browser=spawn(executable,['--no-sandbox','--remote-debugging-port=0','about:blank'],{stdio:['ignore','ignore','pipe']});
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
    const wait=async expression=>{
      for(let i=0;i<60;i++){if(await evalJs(expression))return;await delay(40);}
      throw Error(`Browser state not reached: ${expression}`);
    };
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
      window.walletCalls=[];
      window.ethereum={request:async({method,params})=>{
        walletCalls.push(method);
        if(method==='eth_chainId')return '0xaa36a7';
        if(method==='eth_getTransactionCount')return '0x7';
        if(['eth_accounts','eth_requestAccounts'].includes(method))return [${JSON.stringify(account.address)}];
        if(method==='eth_signTypedData_v4')return new Promise(resolve=>{window.typed=JSON.parse(params[1]);window.finish=resolve;});
        if(method==='eth_sendTransaction'){window.transaction=params[0];return ${JSON.stringify(hash)};}
        throw Error(method);
      }};
    })()`});
    const route=`http://127.0.0.1:${server.address().port}/`;
    async function enter(mode){
      await send('Page.navigate',{url:route});
      await wait(`document.readyState==='complete' && !!document.querySelector('#connect') && !!window.ethereum`);
      await evalJs(`document.querySelector('#connect').click()`);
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
    console.log('Chromium: signed review, explicit wallet send, pending receipt, reload recovery with original hash, no duplicate send.');
  }finally{ws?.close();browser.kill();server.close();}
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
