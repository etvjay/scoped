const {isIP}=require('node:net');
const {getAddress,isHash,zeroAddress}=require('viem');
const {normalize}=require('viem/ens');

function ensName(input){
  if(typeof input!=='string'||!input)throw Error('Missing ENS name');
  const name=normalize(input);
  if(!name.endsWith('.eth'))throw Error('Expected .eth name');
  return name;
}
// Return metadata only. No server-side dereference, even for a seemingly public hostname.
function endpointOnly(input){
  let url;
  try{url=new URL(input);}catch{throw Error('Missing or invalid agent endpoint');}
  const host=url.hostname.replace(/^\[|\]$/g,'').replace(/\.$/,'');
  if(url.protocol!=='https:'||url.username||url.password||url.hash||!host.includes('.')||
    host.endsWith('.localhost')||host.endsWith('.local')||isIP(host))throw Error('Unsafe agent endpoint');
  return url.href;
}
async function resolveAgent({chainId,exporterName,blockNumber},reader){
  if(chainId!==11155111||await reader.getChainId()!==11155111)throw Error('Expected Sepolia');
  if(typeof blockNumber!=='bigint'||blockNumber<0n)throw Error('Expected pinned block');
  const exporter=ensName(exporterName);
  const [nameValue,delegate]=await Promise.all([
    reader.readPointer(exporter,blockNumber),reader.readDelegate(exporter,blockNumber)
  ]);
  if(!nameValue||!delegate||getAddress(delegate)===zeroAddress)throw Error('authority_changed');
  const name=ensName(nameValue);
  const resolved=await reader.resolveSigner(name,blockNumber);
  if(!resolved||getAddress(resolved)!==getAddress(delegate))throw Error('authority_changed');
  const endpoint=endpointOnly(await reader.readEndpoint(name,blockNumber));
  return {name,signer:getAddress(resolved),endpoint,blockNumber};
}
function executionOutcome({hash,receipt,bloxStatus,recordMatches,payoutVerified}){
  if(!isHash(hash))throw Error('Expected original transaction hash');
  let state='unverified';
  if(receipt==='pending')state='submitted';
  else if(receipt==='reverted'||(receipt==='success'&&recordMatches===true&&bloxStatus===6))state='denied';
  else if(receipt==='success'&&recordMatches===true&&bloxStatus===5&&payoutVerified===true)state='confirmed';
  return {hash,state};
}
module.exports={resolveAgent,executionOutcome,ensName,endpointOnly};
