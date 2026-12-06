const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
const {join}=require('node:path');
const {agentHttpHandler}=require('./agent-http.cjs');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {quoteData,acceptanceData,verifySignature}=require('./signing.cjs');

test('CLI reaches the shared tools over HTTP and returns wire-safe results',async t=>{
  const server=createServer(agentHttpHandler(async (method,args)=>{
    if(method!=='get_execution_result'||args.dealId!=='test-deal')throw Error('server-only stack detail');
    return {state:'confirmed',payout:1000000n};
  }));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url='http://127.0.0.1:'+server.address().port;
  const command=join(__dirname,'agent-cli.cjs'),env={...process.env,INVOICE_AGENT_API:url};
  const out=await run(process.execPath,[command,'get_execution_result','{"dealId":"test-deal"}'],{env,timeout:8000});
  assert.deepEqual(JSON.parse(out.stdout),{state:'confirmed',payout:'1000000'});
  await assert.rejects(run(process.execPath,[command,'get_execution_result','{"dealId":"no"}'],{env,timeout:8000}),error=>{
    assert.match(error.stderr,/Agent tool unavailable/);
    assert.doesNotMatch(error.stderr,/server-only/);
    return error.code===1;
  });
});

test('offline CLI produces only a signature for the reviewed Sepolia acceptance',async()=>{
  const key=v.keccak256(v.toHex('isolated CLI fixture signer'));
  const signer=privateKeyToAccount(key);
  const address=i=>v.getAddress(v.toHex(i,{size:20}));
  const settlement=address(7), terms={amountIn:100n,advance:50n,recipient:address(5),
    deadline:BigInt(Math.floor(Date.now()/1000)+600),nonce:1n};
  const signable={chainId:11155111,settlement,terms},quoteDigest=v.hashTypedData(quoteData(signable,0n));
  const typed=acceptanceData({...signable,quoteDigest,invoiceTag:18n});
  const preview={dealId:'test-deal',signer:signer.address,quoteDigest,terms,acceptance:typed};
  const command=join(__dirname,'agent-cli.cjs'),env={...process.env,INVOICE_AGENT_KEY:key};
  const json=x=>JSON.stringify(x,(_,y)=>typeof y==='bigint'?String(y):y);
  const args=['sign_acceptance',json({preview,expectedQuote:quoteDigest})];
  const {stdout}=await run(process.execPath,[command,...args],{env,timeout:5000});
  assert.doesNotMatch(stdout,new RegExp(key));
  const submission=JSON.parse(stdout);
  assert.deepEqual(Object.keys(submission),['dealId','quoteDigest','signature']);
  assert.equal(await verifySignature(typed,submission.signature,signer.address),v.hashTypedData(typed));
  await assert.rejects(run(process.execPath,[command,args[0],json({preview,expectedQuote:v.zeroHash})],
    {env,timeout:5000}),/Reviewed quote does not match/);
});
