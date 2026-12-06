const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {request}=require('node:http');
const {readFileSync}=require('node:fs');
const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
const {StreamableHTTPClientTransport}=require('@modelcontextprotocol/sdk/client/streamableHttp.js');

const endpoint=process.env.INVOICE_PUBLIC_MCP_TEST_URL;
const expectedCatalog=process.env.INVOICE_PUBLIC_MCP_EXPECTED_CATALOG;

test('public preview checks the quote nonce and proof tag at the same block',async()=>{
  const {readOpen}=require('./public-mcp-server.cjs');
  const settlement='0x0000000000000000000000000000000000000003';
  const deal={config:{settlement},terms:{nonce:3n},proof:{signals:[7n]}};
  let consumed, reads=[];
  const client={readContract:async({address,blockNumber,functionName,args})=>{
    assert.equal(address,settlement);assert.equal(blockNumber,42n);
    reads.push([functionName,args[0]]);
    return functionName===consumed;
  }};
  for(const [state,expected] of [[undefined,true],['usedQuote',false],['financed',false]]){
    consumed=state;reads=[];
    assert.equal(await readOpen(client,deal,42n),expected);
    assert.deepEqual(reads,[['usedQuote',3n],['financed',7n]]);
  }
});
// Node's Fetch replaces Host with the URL authority. The local probe needs
// control of this header to mimic Railway and check the server's allowlist.
function localFetch(url,{headers,method,body,signal}={}){
  return new Promise((resolve,reject)=>{
    const req=request(url,{headers:Object.fromEntries(new Headers(headers)),method,signal},async res=>{
      try{
        const chunks=[];
        for await(const chunk of res)chunks.push(chunk);
        resolve(new Response(chunks.length?Buffer.concat(chunks):null,{status:res.statusCode,headers:res.headers}));
      }catch(error){reject(error);}
    });
    req.on('error',reject);
    req.end(body);
  });
}

async function target(t,options){
  if(endpoint)return {url:new URL(endpoint),headers:{},send:fetch};
  const {createPublicMcpServer}=require('./public-mcp-server.cjs');
  const host='invoice-mcp.example';
  const server=createPublicMcpServer({publicHost:host,...options});
  server.listen(0,'127.0.0.1');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  await once(server,'listening');
  return {url:new URL(`http://127.0.0.1:${server.address().port}/mcp`),headers:{Host:host},send:localFetch};
}

test('published quote stays unchanged across rotation; unavailable execution is not reported as pending',{skip:!!endpoint},async t=>{
  const {hashTypedData}=require('viem');
  const {quoteData}=require('./signing.cjs');
  const signerA='0x0000000000000000000000000000000000000001';
  const signerB='0x0000000000000000000000000000000000000002';
  const exporterName='acme.invoice-financing-sandbox.eth', dealId='public-fixture';
  const settlement='0x0000000000000000000000000000000000000003';
  const terms={recipient:signerA,amountIn:'100000000000000',advance:'1000000',deadline:'600',nonce:'2'};
  const quoteDigest=hashTypedData(quoteData({chainId:11155111,settlement,
    terms:{...terms,amountIn:100000000000000n,advance:1000000n,deadline:600n,nonce:2n}},1n));
  const proof={a:['1','2'],b:[['3','4'],['5','6']],c:['7','8'],signals:['9','10','11','12','13','14',
    terms.advance,String(BigInt(quoteDigest)>>128n),String(BigInt.asUintN(128,BigInt(quoteDigest)))]};
  const lenderSignature={v:27,r:'0x'+'01'.repeat(32),s:'0x'+'02'.repeat(32)};
  let delegate=signerA, resolved=signerA, timestamp=5n, capacity='open';
  const {url,headers,send}=await target(t,{entries:[{chainId:11155111,exporterName,dealId,terms,proof,quoteDigest,settlement,lenderSignature}],
    isOpen:async(deal,at)=>{
      assert.equal(deal.id,dealId);assert.equal(at,20n);
      if(capacity==='unverified')throw Error('Provider unavailable');
      return capacity==='open';
    },
    getHead:async()=>({number:20n,timestamp}),readersFor:()=>({
      getChainId:async()=>11155111,
      readPointer:async(_,at)=>{assert.equal(at,20n);return resolved===signerA?'agent-a.demo.eth':'agent-b.demo.eth';},
      readDelegate:async()=>delegate,resolveSigner:async()=>resolved,readEndpoint:async()=> 'https://agent.example/mcp'
    })});
  const client=new Client({name:'public-deal-test',version:'1.0.0'});
  t.after(()=>client.close());
  await client.connect(new StreamableHTTPClientTransport(url,{requestInit:{headers},fetch:send}));
  const call=(name,args={dealId})=>client.callTool({name,arguments:args});
  const read=async(name,args)=>{const r=await call(name,args);assert.notEqual(r.isError,true);return JSON.parse(r.content[0].text);};
  const quote=await read('get_quote_and_proof');
  assert.deepEqual(quote,{chainId:11155111,dealId,terms,proof,quoteDigest,settlement,lenderSignature});
  assert.equal((await read('resolve_deal',{dealId,exporterName})).signer,signerA);
  assert.equal((await call('resolve_deal',{dealId,exporterName:'forge.invoice-financing-sandbox.eth'})).content[0].text,
    'Deal namespace mismatch');
  const first=await read('preview_close');
  delegate=signerB;
  assert.equal((await call('preview_close')).content[0].text,'authority_changed');
  resolved=signerB;
  const rotated=await read('preview_close');
  assert.equal(rotated.signer,signerB);
  assert.deepEqual(rotated.acceptance,first.acceptance);
  assert.deepEqual(await read('get_quote_and_proof'),quote);
  capacity='consumed';
  assert.equal((await call('preview_close')).content[0].text,'Deal already consumed');
  assert.deepEqual(await read('get_quote_and_proof'),quote);
  capacity='unverified';
  assert.equal((await call('preview_close')).content[0].text,'Agent tool unavailable');
  capacity='open';
  timestamp=600n;
  assert.equal((await call('preview_close')).content[0].text,'Quote expired');
  const result=await call('get_execution_result');
  assert.equal(result.isError,true);
  assert.equal(result.content[0].text,'Execution results are not published');
});

test('MCP handshake, read tools, and explicit close denial',async t=>{
  const {url,headers,send}=await target(t);
  const client=new Client({name:'railway-invoice-probe',version:'1.0.0'});
  const transport=new StreamableHTTPClientTransport(url,{requestInit:{headers},fetch:send});
  t.after(()=>client.close());
  await client.connect(transport);
  assert.equal(client.getServerVersion().name,'sepolia-invoice-financing');
  assert.deepEqual((await client.listTools()).tools.map(tool=>tool.name).sort(),
    ['get_execution_result','get_quote_and_proof','preview_close','resolve_deal']);
  for(const [name,args,message] of [
    ['get_quote_and_proof',{dealId:'unknown-deal'},'Deal not found'],
    ['get_quote_and_proof',{dealId:'invalid/id'},'Invalid agent tool input'],
    ['submit_acceptance',{dealId:'unknown-deal'},'Close submission is disabled']
  ]){
    const result=await client.callTool({name,arguments:args});
    assert.equal(result.isError,true);
    assert.equal(result.content[0].text,message);
  }
});

test('HTTP keeps the MCP route narrow and bounds the body',async t=>{
  const {url,headers,send}=await target(t);
  assert.equal((await send(url,{headers})).status,405);
  assert.equal((await send(new URL('/tools',url),{method:'POST',headers})).status,404);
  const json={...headers,'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
  assert.equal((await send(url,{method:'POST',headers:{...json,Origin:'https://example.com'},body:'{}'})).status,403);
  assert.equal((await send(url,{method:'POST',headers:json,body:' '.repeat(8193)})).status,413);
  if(!endpoint){
    assert.equal((await send(url,{method:'POST',headers:{...json,Host:'wrong.example'},body:'{}'})).status,403);
  }
});

test('packaged endpoint returns the explicitly selected public projection',{skip:!endpoint||!expectedCatalog},async t=>{
  const client=new Client({name:'catalog-release-probe',version:'1.0.0'});
  t.after(()=>client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint)));
  const entries=JSON.parse(readFileSync(expectedCatalog,'utf8'));
  assert.ok(entries.length>0);
  for(const {exporterName,...expected} of entries){
    const result=await client.callTool({name:'get_quote_and_proof',arguments:{dealId:expected.dealId}});
    assert.notEqual(result.isError,true);
    assert.deepEqual(JSON.parse(result.content[0].text),expected);
  }
});
