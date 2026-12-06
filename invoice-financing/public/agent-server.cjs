const {createServer}=require('node:http');
const {agentApi}=require('./agent-api.cjs');
const {agentHttpHandler}=require('./agent-http.cjs');
const {agentMcpHttpHandler}=require('./agent-mcp.cjs');
const {createSepoliaReader,sepoliaReaders}=require('./chain.cjs');
const {readOpen}=require('./sepolia-agent-reader.cjs');
const {openDealStore}=require('./deal-store.cjs');
const {openCloseJournal}=require('./close-journal.cjs');
const {reconcileClose}=require('./close-worker.cjs');
const {privateKeyToAccount}=require('viem/accounts');
const v=require('viem');
const {openPairingStore}=require('./pairing-workflow.cjs');
const {createPairingLookup}=require('./pairing.cjs');
const {createVerifiedParticipantFunding}=require('./participant-backend.cjs');
const {createClosePipeline}=require('./close-pipeline.cjs');
const {openBudget}=require('./funding.cjs');

function createAgentServer({client,deals,journal,submitClose}){
  const invoke=agentApi({
    loadDeal:id=>deals.get(id),
    getHead:()=>client.getBlock(),
    readersFor:deal=>sepoliaReaders(client,{exporterName:deal.exporterName,settlement:deal.config.settlement}),
    async assertPreviewOpen(deal,blockNumber){
      if(!await readOpen(client,deal,blockNumber))throw Error('Deal already consumed');
    },
    submitClose:submitClose??(()=>{throw Error('Close submission is disabled');}),
    readResult:deal=>reconcileClose({client,journal,deal})
  });
  const legacy=agentHttpHandler(invoke),mcp=agentMcpHttpHandler(invoke);
  return createServer({requestTimeout:20000,headersTimeout:10000},
    (req,res)=>req.url==='/mcp'?mcp(req,res):legacy(req,res));
}

function configuredCloseSigners({lenderKey,relayKey,approved=[]}){
  const key=value=>typeof value==='string'&&/^0x[0-9a-fA-F]{64}$/.test(value);
  if(!key(lenderKey)||!key(relayKey))throw Error('Expected both scoped signer keys');
  const lender=privateKeyToAccount(lenderKey),relay=privateKeyToAccount(relayKey);
  if(lender.address===relay.address)throw Error('Expected separate scoped signer keys');
  if(!Array.isArray(approved)||approved.some(x=>!v.isHash(x)))throw Error('Expected exact approved close hashes');
  const exact=new Set(approved.map(x=>x.toLowerCase()));
  return {
    async signLender({address,typedData}){
      if(!v.isAddressEqual(address,lender.address))throw Error('Wrong configured lender signer');
      return lender.signTypedData(typedData);
    },
    async signBroadcaster({stage,from,chainId,to,data,nonce,value,gas,maxFeePerGas,maxPriorityFeePerGas}){
      if(stage!=='close'||chainId!==11155111||!v.isAddressEqual(from,relay.address))throw Error('Wrong configured broadcaster');
      return relay.signTransaction({type:'eip1559',chainId,to,data,nonce,value,gas,maxFeePerGas,maxPriorityFeePerGas});
    },
    authorizeBroadcast:({chainId,hash})=>chainId===11155111&&typeof hash==='string'&&exact.has(hash.toLowerCase())
  };
}

async function main(){
  const env=process.env;
  const {SEPOLIA_RPC_URL,INVOICE_DEAL_DB,INVOICE_CLOSE_DB,INVOICE_AGENT_PORT='8787',INVOICE_PAIR_DB,
    INVOICE_REGISTRAR_ADDRESS,INVOICE_LENDER_AGENT_KEY,INVOICE_BROADCASTER_KEY,INVOICE_APPROVED_CLOSE_HASHES,
    INVOICE_SANDBOX_BUDGET_DB,INVOICE_SANDBOX_TREASURY,INVOICE_SANDBOX_CAP,INVOICE_SANDBOX_COOLDOWN}=env;
  if(!SEPOLIA_RPC_URL||new URL(SEPOLIA_RPC_URL).protocol!=='https:'||!INVOICE_DEAL_DB||!INVOICE_CLOSE_DB){
    throw Error('Set HTTPS RPC, deal store, and close journal configuration');
  }
  const port=Number(INVOICE_AGENT_PORT);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid listen port');
  const client=createSepoliaReader(SEPOLIA_RPC_URL);
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const resources=[];
  const closeAll=()=>resources.splice(0).reverse().forEach(resource=>resource.close());
  try{
    const deals=openDealStore(INVOICE_DEAL_DB);resources.push(deals);
    const journal=openCloseJournal(INVOICE_CLOSE_DB);resources.push(journal);
    let submitClose;
    if([INVOICE_LENDER_AGENT_KEY,INVOICE_BROADCASTER_KEY,INVOICE_APPROVED_CLOSE_HASHES].some(x=>x!==undefined)){
      const signers=configuredCloseSigners({lenderKey:INVOICE_LENDER_AGENT_KEY,relayKey:INVOICE_BROADCASTER_KEY,
        approved:INVOICE_APPROVED_CLOSE_HASHES?.split(',')});
      const artifact=require('../../out/TenantClose.sol/TenantClose.json');
      const pairs=openPairingStore(INVOICE_PAIR_DB);resources.push(pairs);
      const registrar=v.getAddress(INVOICE_REGISTRAR_ADDRESS);
      const lookupPairing=createPairingLookup({client,registrar,artifact,getRecord:id=>pairs.getRecord(id)});
      let budget;
      if(INVOICE_SANDBOX_BUDGET_DB!==undefined){
        budget=openBudget({file:INVOICE_SANDBOX_BUDGET_DB,treasury:INVOICE_SANDBOX_TREASURY,
          cap:BigInt(INVOICE_SANDBOX_CAP),cooldownSeconds:Number(INVOICE_SANDBOX_COOLDOWN)});
        resources.push(budget);
      }
      const verifiedFunding=createVerifiedParticipantFunding({client,budget,lookupPairing});
      submitClose=createClosePipeline({client,journal,verifiedFunding,...signers,limits:{
        innerGas:12000000n,maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:1500000000000000n}});
    }
    const server=createAgentServer({client,deals,journal,submitClose});
    server.once('close',closeAll);
    server.once('error',()=>{closeAll();console.error('Unable to listen on the agent port');process.exitCode=1;});
    server.listen(port,'127.0.0.1',()=>console.log(`${submitClose?'Approval-gated':'Read-only'} invoice agent API listening on 127.0.0.1:${port}`));
  }catch(error){closeAll();throw error;}
}

if(require.main===module)main().catch(()=>{
  console.error('Unable to start the read-only agent service; check Sepolia RPC and database configuration');
  process.exitCode=1;
});
module.exports={createAgentServer,configuredCloseSigners};
