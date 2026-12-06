const {test}=require('node:test');
const assert=require('node:assert/strict');
const address='0x0000000000000000000000000000000000000001';

test('a wallet connection on the wrong chain cannot select funding until switched',async()=>{
  const {createWalletFlow}=await import('./web/wallet.mjs');
  let chain='0x1';
  const calls=[];
  const wallet=createWalletFlow({request:async({method,params})=>{
    calls.push(method);
    if(method==='wallet_switchEthereumChain'){
      assert.deepEqual(params,[{chainId:'0xaa36a7'}]);chain=params[0].chainId;return null;
    }
    return method==='eth_chainId'?chain:[address];
  }});
  assert.equal((await wallet.connect()).state,'wrong_network');
  assert.throws(()=>wallet.chooseFunding('sandbox'),/Connect to Sepolia/);
  assert.equal((await wallet.switchChain()).state,'ready');
  assert.equal(wallet.chooseFunding('sandbox').mode,'sandbox');
  assert.equal(wallet.chooseFunding('byo').mode,'byo');
  assert.ok(!calls.includes('eth_sendTransaction'));
});

test('wallet and network changes clear the selected mode and cancel a stale connection',async()=>{
  const {createWalletFlow}=await import('./web/wallet.mjs');
  let resolve, wait=false;
  const wallet=createWalletFlow({request:async({method})=>{
    if(method==='eth_chainId')return '0xaa36a7';
    return wait?new Promise(r=>{resolve=r;}):[address];
  }});
  await wallet.connect();
  wallet.chooseFunding('byo');
  wait=true;
  const connection=wallet.connect();
  wallet.invalidate();
  resolve([address]);
  assert.deepEqual(await connection,{state:'disconnected',account:null,mode:null});
});

test('a wallet switch event can refresh accounts before the switch RPC resolves',async()=>{
  const {createWalletFlow}=await import('./web/wallet.mjs');
  let chain='0x1', eventRefresh;
  const wallet=createWalletFlow({request:async({method})=>{
    if(method==='eth_chainId')return chain;
    if(method==='wallet_switchEthereumChain'){
      chain='0xaa36a7';
      wallet.invalidate();
      eventRefresh=wallet.refresh();
      return null;
    }
    return [address];
  }});
  await wallet.connect();
  await wallet.switchChain();
  assert.equal((await eventRefresh).state,'ready');
  assert.equal(wallet.chooseFunding('byo').mode,'byo');
});
