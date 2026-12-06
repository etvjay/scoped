const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {request}=require('node:http');
const {createAgentServer,configuredCloseSigners}=require('./agent-server.cjs');
const {generatePrivateKey,privateKeyToAccount}=require('viem/accounts');
const {parseTransaction,recoverTransactionAddress,toHex}=require('viem');
const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
const {StreamableHTTPClientTransport}=require('@modelcontextprotocol/sdk/client/streamableHttp.js');

async function startAgent(t){
  const deal={id:'deal-1',chainId:11155111,quoteDigest:toHex(1,{size:32})};
  const server=createAgentServer({
    client:{},deals:{get:id=>id===deal.id?deal:null},journal:{get:()=>null},
    submitClose:()=>assert.fail('Remote MCP cannot submit a close')
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  return new URL('http://127.0.0.1:'+server.address().port+'/mcp');
}

test('an MCP client can discover and call read tools but cannot submit',async t=>{
  const url=await startAgent(t);
  const client=new Client({name:'local-integration-test',version:'1.0.0'});
  t.after(()=>client.close());
  await client.connect(new StreamableHTTPClientTransport(url));
  const {tools}=await client.listTools();
  assert.deepEqual(tools.map(tool=>tool.name),[
    'resolve_deal','get_quote_and_proof','preview_close','get_execution_result'
  ]);
  const result=await client.callTool({name:'get_execution_result',arguments:{dealId:'deal-1'}});
  assert.deepEqual(result.content,[{type:'text',text:'{"state":"not_submitted"}'}]);
  const denied=await client.callTool({name:'submit_acceptance',arguments:{}});
  assert.equal(denied.isError,true);
  assert.equal(denied.content[0].text,'Close submission is disabled');
});

test('local MCP rejects browser origins, foreign hosts, and invalid requests',async t=>{
  const url=await startAgent(t);
  const post=(headers,body='{}')=>fetch(url,{method:'POST',headers:{
    'Content-Type':'application/json','Accept':'application/json, text/event-stream',...headers
  },body});
  assert.equal((await post({Origin:'https://example.com'})).status,403);
  const status=(headers,body)=>new Promise((resolve,reject)=>{
    const req=request(url,{method:'POST',headers:{'Content-Type':'application/json',...headers}},res=>{
      res.resume();
      resolve(res.statusCode);
    });
    req.once('error',reject);
    req.end(body);
  });
  assert.equal(await status({Host:'example.com'},'{}'),403);
  assert.equal((await post({},' '.repeat(8193))).status,413);
  assert.equal(await status({'Transfer-Encoding':'chunked'},' '.repeat(8193)),413);
  assert.equal((await post({},'{')).status,400);
  assert.equal((await fetch(url)).status,405);
});

test('server reads persisted outcomes without needing keys and never broadcasts by default',async t=>{
  const deal={id:'deal-1',chainId:11155111,quoteDigest:'0x'+'1'.repeat(64)};
  const server=createAgentServer({
    client:{},
    deals:{get:id=>id===deal.id?deal:null},
    journal:{get:()=>null}
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/tools',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({method:'get_execution_result',args:{dealId:deal.id}})
  });
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{result:{state:'not_submitted'}});
});

test('configured agent signers are separate and an approval applies to only one exact hash',async()=>{
  const lenderKey=generatePrivateKey(),relayKey=generatePrivateKey();
  const lender=privateKeyToAccount(lenderKey),relay=privateKeyToAccount(relayKey);
  const approved=toHex(1,{size:32});
  assert.throws(()=>configuredCloseSigners({lenderKey,relayKey:lenderKey,approved:[]}),/separate/);
  const signer=configuredCloseSigners({lenderKey,relayKey,approved:[approved]});
  assert.equal(signer.authorizeBroadcast({chainId:11155111,hash:approved}),true);
  assert.equal(signer.authorizeBroadcast({chainId:1,hash:approved}),false);
  assert.equal(signer.authorizeBroadcast({chainId:11155111,hash:toHex(2,{size:32})}),false);
  const step={stage:'close',chainId:11155111,from:relay.address,to:lender.address,data:'0x1234',nonce:7,
    value:0n,gas:50000n,maxFeePerGas:4n,maxPriorityFeePerGas:1n,maxCost:200000n};
  await assert.rejects(signer.signBroadcaster({...step,from:lender.address}),/broadcaster/);
  await assert.rejects(signer.signLender({address:relay.address,typedData:{}}),/lender/);
  const raw=await signer.signBroadcaster(step);
  assert.equal(await recoverTransactionAddress({serializedTransaction:raw}),relay.address);
  assert.equal(parseTransaction(raw).nonce,7);
});

test('operator agent preview rejects a consumed deal at the same block as authority reads',async t=>{
  const v=require('viem');
  const addr=n=>v.toHex(n,{size:20});
  const exporterName='owner.invoice-financing-sandbox.eth',agent='agent.eth',signer=addr(1);
  const deal={id:'deal-consumed',chainId:11155111,exporterName,config:{settlement:addr(2)},
    terms:{recipient:addr(3),amountIn:100000000000000n,advance:1000000n,deadline:500n,nonce:7n},
    quoteDigest:toHex(3,{size:32}),lenderSignature:{v:27,r:toHex(1,{size:32}),s:toHex(2,{size:32})},
    proof:{a:[1n,2n],b:[[3n,4n],[5n,6n]],c:[7n,8n],signals:Array(9).fill(9n)}};
  let consumed=false;
  const checks=[];
  const client={getChainId:async()=>11155111,getBlock:async()=>({number:42n,timestamp:200n}),
    readContract:async({functionName,args,blockNumber})=>{
      assert.equal(blockNumber,42n);
      if(functionName==='currentDelegate')return signer;
      if(functionName==='usedQuote'||functionName==='financed'){
        checks.push([functionName,args[0]]);return functionName==='usedQuote'&&consumed;
      }
      assert.equal(functionName,'resolve');
      const abi=v.parseAbi(['function addr(bytes32,uint256) view returns(bytes)','function text(bytes32,string) view returns(string)']);
      const call=v.decodeFunctionData({abi,data:args[1]});
      const result=call.functionName==='addr'?signer:
        call.args[1]==='invoice-financing.agent'?agent:'https://agent.example/mcp';
      return [v.encodeFunctionResult({abi,functionName:call.functionName,result}),addr(4)];
    }};
  const server=createAgentServer({client,deals:{get:()=>deal}});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const call=method=>fetch('http://127.0.0.1:'+server.address().port+'/tools',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({method,args:{dealId:deal.id}})});
  assert.equal((await call('preview_close')).status,200);
  consumed=true;
  const denied=await call('preview_close');
  assert.equal(denied.status,400);
  assert.deepEqual(await denied.json(),{error:'Deal already consumed'});
  assert.deepEqual(checks,[['usedQuote',7n],['financed',9n],['usedQuote',7n],['financed',9n]]);
  assert.equal((await call('get_quote_and_proof')).status,200);
});
