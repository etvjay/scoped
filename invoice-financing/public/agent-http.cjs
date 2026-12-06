const {schemas}=require('./agent-api.cjs');
const {errorText,stringify}=require('./agent-mcp.cjs');
const MAX_BODY=8192;

function agentHttpHandler(invoke){
  return async (request,response)=>{
    function reply(status,payload){
      response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      response.end(stringify(payload));
    }
    if(request.url!=='/tools'||request.method!=='POST')return reply(404,{error:'Not found'});
    if(request.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,{error:'Expected JSON'});
    let parsed;
    try{
      const chunks=[];
      let size=0;
      for await(const chunk of request){
        size+=chunk.length;
        if(size>MAX_BODY)return reply(413,{error:'Request too large'});
        chunks.push(chunk);
      }
      parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{return reply(400,{error:'Invalid agent tool input'});}
    if(!parsed||Object.keys(parsed).length!==2||!Object.hasOwn(parsed,'args')||
      !Object.hasOwn(schemas,parsed.method))return reply(400,{error:'Invalid agent tool input'});
    try{return reply(200,{result:await invoke(parsed.method,parsed.args)});}
    catch(error){return reply(400,{error:errorText(error)});}
  };
}

// Only call the explicitly configured backend, never a URL from an ENS record.
function connectAgentHttp(url){
  const origin=new URL(url);
  if((origin.protocol!=='https:'&&!(origin.protocol==='http:'&&origin.hostname==='127.0.0.1'))||
    origin.username||origin.password||origin.hash||origin.search||origin.pathname!=='/'){
    throw Error('Expected a trusted HTTPS API origin or a local fixture');
  }
  const endpoint=new URL('/tools',origin);
  return async (method,args)=>{
    if(!Object.hasOwn(schemas,method))throw Error('Invalid agent tool input');
    const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json'},body:stringify({method,args})});
    const output=await response.json();
    if(!response.ok)throw Error(errorText(new Error(output?.error)));
    if(!Object.hasOwn(output,'result'))throw Error('Agent tool unavailable');
    return output.result;
  };
}

module.exports={agentHttpHandler,connectAgentHttp};
