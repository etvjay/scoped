const {test}=require('node:test');
const assert=require('node:assert/strict');
const {payHedera}=require('../scripts/pay-hedera.cjs');
const {runTachi,submitTachi}=require('../scripts/submit-tachi.cjs');
const b64=j=>Buffer.from(JSON.stringify(j)).toString('base64');
test('Hedera requests approval and submits exactly one signed retry',async()=>{
  const config={endpoint:'https://fixture.example/job',payer:'0.0.1',payTo:'0.0.2',feePayer:'0.0.3',amount:'1000'};
  const network='hedera:testnet',transactionId='0.0.3@123.456';
  const challenge={x402Version:2,resource:{url:config.endpoint},accepts:[{
    scheme:'exact',network,asset:'0.0.0',payTo:config.payTo,amount:config.amount,
    extra:{feePayer:config.feePayer},maxTimeoutSeconds:60
  }]};
  let writes=0;
  const events=[];
  const opts={emit:e=>events.push(e),sign:async()=>({signature:'signed',transactionId}),
    fetcher:async(_,o)=>{
      assert.equal(o.redirect,'error');
      if (!o.headers) return new Response(null,{status:402,headers:{'payment-required':b64(challenge)}});
      writes++;
      assert.equal(o.headers['PAYMENT-SIGNATURE'],'signed');
      return new Response(null,{headers:{'payment-response':b64({success:true,network,transaction:transactionId})}});
    }};
  await payHedera(config,null,opts);
  assert.equal(writes,0);
  await assert.rejects(payHedera(config,'--approve=bad',opts),/digest/);
  assert.equal(writes,0);
  await payHedera(config,'--approve='+events[0].digest,opts);
  assert.equal(writes,1);
  assert.deepEqual(events.map(e=>e.state),['approval-required','submitting','facilitator-confirmed']);
});

test('Tachi SDK builds an approval preview without signing',async()=>{
  const events=[];
  const config={pubKey:'11'.repeat(32),input:'22'.repeat(32),inputSats:'1000',gasLimit:'30000',
    nonce:'0',to:'33'.repeat(20),data:'12345678'};
  await runTachi(config,null,e=>events.push(e));
  assert.equal(events[0].state,'approval-required');
  assert.equal(events[0].plan.feeSats,'30');
  assert.equal(events[0].plan.changeSats,'970');
});

test('Tachi submits once and distinguishes acceptance from execution',async()=>{
  const states=[];
  const sdk={signEVMTx:async tx=>tx,evmTxHash:async()=> 'aa'.repeat(32),EVM_CHAIN_ID:0x54434849};
  let sends=0;
  const client={sendEvmTx:async()=>{ sends++; return {result:{code:0}}; },
    getEvmReceipt:async()=>({status:0})};
  await assert.rejects(submitTachi({sdk,client,tx:{},emit:e=>states.push(e.state)}),/reverted/);
  assert.equal(sends,1);
  assert.deepEqual(states,['submitting','submitted','reverted']);
});
