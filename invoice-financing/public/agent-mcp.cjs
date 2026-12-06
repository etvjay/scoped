const {Server}=require('@modelcontextprotocol/sdk/server/index.js');
const {StreamableHTTPServerTransport}=require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const {ListToolsRequestSchema,CallToolRequestSchema}=require('@modelcontextprotocol/sdk/types.js');
const {schemas}=require('./agent-tool-schema.cjs');

const descriptions={
  resolve_deal:'Resolve a stored deal and its current ENS delegate.',
  get_quote_and_proof:'Read the public quote, signature and Groth16 proof.',
  preview_close:'Get the exact typed acceptance for the current delegate.',
  submit_acceptance:'Submit a signature made by the current delegate over the reviewed quote.',
  get_execution_result:'Reconcile the original transaction and report its verified outcome.'
};
const safeErrors=new Set(['Invalid agent tool input','Deal not found','Deal namespace mismatch',
  'authority_changed','Quote expired','Reviewed quote does not match','Close submission is disabled',
  'Execution results are not published','Deal already consumed']);
const errorText=error=>safeErrors.has(error?.message)?error.message:'Agent tool unavailable';
const stringify=value=>JSON.stringify(value,(_,x)=>typeof x==='bigint'?String(x):x);

function createAgentMcp(invoke,{readOnly=false}={}){
  const server=new Server({name:'sepolia-invoice-financing',version:'0.1.0'},{capabilities:{tools:{}}});
  const available=name=>!readOnly||name!=='submit_acceptance';
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools:Object.entries(schemas).filter(([name])=>available(name)).map(([name,inputSchema])=>
    ({name,inputSchema,description:descriptions[name]}))}));
  server.setRequestHandler(CallToolRequestSchema,async({params:{name,arguments:args}})=>{
    try{
      if(!available(name))throw Error('Close submission is disabled');
      return {content:[{type:'text',text:stringify(await invoke(name,args))}]};
    }
    catch(error){return {isError:true,content:[{type:'text',text:errorText(error)}]};}
  });
  return server;
}

function agentMcpHttpHandler(invoke,{publicHost}={}){
  const maxBody=8192;
  return async (request,response)=>{
    const reply=(status,message,headers={})=>{
      response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});
      response.end(stringify({jsonrpc:'2.0',id:null,error:{code:-32600,message}}));
    };
    const {localPort,remoteAddress}=request.socket;
    const hosts=['127.0.0.1:'+localPort,'localhost:'+localPort];
    const expectedHost=publicHost===undefined ? remoteAddress==='127.0.0.1'&&hosts.includes(request.headers.host)
      : Boolean(publicHost)&&request.headers.host?.toLowerCase()===publicHost.toLowerCase();
    if(!expectedHost||request.headers.origin!==undefined){
      return reply(403,publicHost===undefined?'Expected a local, non-browser client':'Expected the configured host and no Origin');
    }
    if(request.method!=='POST')return reply(405,'Expected POST',{Allow:'POST'});
    if(request.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,'Expected JSON');
    if(Number(request.headers['content-length'])>maxBody)return reply(413,'Request too large');
    let body;
    try{
      const chunks=[];
      let size=0;
      for await(const chunk of request.iterator({destroyOnReturn:false})){
        size+=chunk.length;
        if(size>maxBody)return reply(413,'Request too large',{Connection:'close'});
        chunks.push(chunk);
      }
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{return reply(400,'Invalid JSON');}
    const server=createAgentMcp(invoke,{readOnly:true});
    const transport=new StreamableHTTPServerTransport({enableJsonResponse:true});
    response.setHeader('Cache-Control','no-store');
    response.once('close',()=>{void server.close();});
    try{
      await server.connect(transport);
      await transport.handleRequest(request,response,body);
    }catch{
      if(!response.headersSent)reply(500,'Agent tool unavailable');
      else response.destroy();
    }
  };
}

module.exports={createAgentMcp,agentMcpHttpHandler,errorText,stringify};
