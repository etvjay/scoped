const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
const {InMemoryTransport}=require('@modelcontextprotocol/sdk/inMemory.js');
const {createAgentMcp}=require('./agent-mcp.cjs');

test('real MCP client lists scoped tools and receives a JSON-safe response',async t=>{
  const server=createAgentMcp(async(name,args)=>{
    if(name!=='get_execution_result'||args.dealId!=='deal-1')throw Error('do not leak this internal diagnostic');
    return {state:'confirmed',payout:1000000n};
  });
  const client=new Client({name:'external-test-client',version:'1.0.0'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  t.after(async()=>{await client.close();await server.close();});
  const {tools}=await client.listTools();
  assert.equal(tools.length,5);
  const submit=tools.find(x=>x.name==='submit_acceptance');
  assert.deepEqual(submit.inputSchema.required,['dealId','quoteDigest','signature']);
  assert.equal(submit.inputSchema.additionalProperties,false);
  const outcome=await client.callTool({name:'get_execution_result',arguments:{dealId:'deal-1'}});
  assert.deepEqual(JSON.parse(outcome.content[0].text),{state:'confirmed',payout:'1000000'});
  const failed=await client.callTool({name:'get_execution_result',arguments:{dealId:'unknown'}});
  assert.equal(failed.isError,true);
  assert.doesNotMatch(failed.content[0].text,/internal diagnostic/);
});
