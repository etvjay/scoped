const {createServer}=require('node:http');
const {parseAbi}=require('viem');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {agentMcpHttpHandler}=require('./agent-mcp.cjs');
const {agentApi}=require('./agent-api.cjs');
const {loadPublicCatalog}=require('./public-catalog.cjs');
const {createSepoliaReader,sepoliaReaders}=require('./sepolia-agent-reader.cjs');

const consumptionAbi=parseAbi(['function usedQuote(uint256) view returns(bool)','function financed(uint256) view returns(bool)']);
async function readOpen(client,deal,blockNumber){
  const results=await Promise.all([['usedQuote',deal.terms.nonce],['financed',deal.proof.signals[0]]].map(
    ([functionName,id])=>client.readContract({address:deal.config.settlement,abi:consumptionAbi,functionName,args:[id],blockNumber})));
  if(results.some(result=>typeof result!=='boolean'))throw Error('Could not verify deal consumption');
  return results.every(result=>!result);
}

function createPublicMcpServer({publicHost='',entries=[],getHead,readersFor,isOpen}={}){
  const loadDeal=loadPublicCatalog(entries);
  const deny=message=>()=>{throw Error(message);};
  const invoke=agentApi({loadDeal,getHead,readersFor,
    async assertPreviewOpen(deal,blockNumber){
      const state=await isOpen(deal,blockNumber);
      if(state===false)throw Error('Deal already consumed');
      if(state!==true)throw Error('Could not verify deal consumption');
    },
    submitClose:deny('Close submission is disabled'),readResult:deny('Execution results are not published')});
  const mcp=agentMcpHttpHandler(invoke,{publicHost});
  return createServer({requestTimeout:20000,headersTimeout:10000,connectionsCheckingInterval:1000},(req,res)=>{
    if(req.url==='/mcp')return mcp(req,res);
    res.writeHead(404,{'Cache-Control':'no-store'});
    res.end();
  });
}

function readCatalog(){
  try{return JSON.parse(readFileSync(join(__dirname,'public-catalog.json'),'utf8'));}
  catch(error){if(error.code==='ENOENT')return [];throw Error('Could not read the public catalog');}
}

if(require.main===module){
  const port=Number(process.env.PORT??8080);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid listen port');
  const entries=readCatalog();
  const client=createSepoliaReader('https://ethereum-sepolia-rpc.publicnode.com');
  const server=createPublicMcpServer({publicHost:process.env.RAILWAY_PUBLIC_DOMAIN,entries,
    getHead:()=>client.getBlock(),
    isOpen:(deal,blockNumber)=>readOpen(client,deal,blockNumber),
    readersFor:deal=>sepoliaReaders(client,{exporterName:deal.exporterName,settlement:deal.config.settlement})});
  server.listen(port,'0.0.0.0',()=>console.log(`Read-only invoice MCP listening on port ${port} (${entries.length} published deals)`));
}

module.exports={createPublicMcpServer,readOpen};
