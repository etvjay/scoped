const {connectAgentHttp}=require('./agent-http.cjs');
const {createAgentMcp,stringify}=require('./agent-mcp.cjs');
const {StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {quoteData,acceptanceData}=require('./signing.cjs');

function uint(value){
  if(typeof value!=='string'||!/^\d{1,78}$/.test(value))throw Error('Invalid preview integer');
  return BigInt(value);
}
async function signAcceptance({preview,expectedQuote}){
  if(!v.isHash(expectedQuote)||expectedQuote.toLowerCase()!==preview.quoteDigest?.toLowerCase()){
    throw Error('Reviewed quote does not match');
  }
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(preview.dealId))throw Error('Invalid deal identifier');
  const {chainId,verifyingContract:settlement}=preview.acceptance.domain;
  const {amountIn,advance,recipient,deadline,nonce}=preview.terms;
  const terms={amountIn:uint(amountIn),advance:uint(advance),recipient,deadline:uint(deadline),nonce:uint(nonce)};
  const input={chainId,settlement,terms};
  const actual=v.hashTypedData(quoteData(input,BigInt(Math.floor(Date.now()/1000))));
  if(actual.toLowerCase()!==expectedQuote.toLowerCase()||preview.acceptance.message.quote!==actual){
    throw Error('Reviewed quote does not match');
  }
  const signable=acceptanceData({...input,quoteDigest:actual,invoiceTag:uint(preview.acceptance.message.invoiceTag)});
  let signer;
  try{
    if(!v.isHash(process.env.INVOICE_AGENT_KEY))throw Error();
    signer=privateKeyToAccount(process.env.INVOICE_AGENT_KEY);
  }catch{throw Error('Set a valid scoped INVOICE_AGENT_KEY locally');}
  if(!v.isAddress(preview.signer)||!v.isAddressEqual(signer.address,preview.signer))throw Error('authority_changed');
  const {r,s,v:recovery}=v.parseSignature(await signer.signTypedData(signable));
  return {dealId:preview.dealId,quoteDigest:actual,signature:{v:Number(recovery),r,s}};
}

async function main(){
  const [method,json,...extra]=process.argv.slice(2);
  if(!method||extra.length||(method==='mcp'?json!==undefined:json===undefined)){
    throw Error('Usage: agent-cli.cjs <tool> <JSON args> | mcp');
  }
  if(method==='sign_acceptance'){
    process.stdout.write(stringify(await signAcceptance(JSON.parse(json)))+'\n');
    return;
  }
  if(!process.env.INVOICE_AGENT_API)throw Error('Set INVOICE_AGENT_API to the trusted backend origin');
  const invoke=connectAgentHttp(process.env.INVOICE_AGENT_API);
  if(method==='mcp'){
    await createAgentMcp(invoke).connect(new StdioServerTransport());
    return;
  }
  const result=await invoke(method,JSON.parse(json));
  process.stdout.write(stringify(result)+'\n');
}
if(require.main===module)main().catch(error=>{
  process.stderr.write(error.message+'\n');
  process.exitCode=1;
});
