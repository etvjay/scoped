const v=require('viem');
const {normalize,namehash,packetToBytes}=require('viem/ens');
const UNIVERSAL_RESOLVER='0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe';
const POINTER_KEY='invoice-financing.agent';
const ENDPOINT_KEY='agent-endpoint[mcp]';
const resolver=v.parseAbi(['function resolve(bytes,bytes) view returns(bytes,address)']);
const record=v.parseAbi(['function addr(bytes32,uint256) view returns(bytes)','function text(bytes32,string) view returns(string)']);
const close=v.parseAbi(['function currentDelegate() view returns(address)']);
const consumption=v.parseAbi(['function usedQuote(uint256) view returns(bool)','function financed(uint256) view returns(bool)']);

async function readOpen(client,deal,blockNumber){
  const results=await Promise.all([['usedQuote',deal.terms.nonce],['financed',deal.proof.signals[0]]].map(
    ([functionName,id])=>client.readContract({address:deal.config.settlement,abi:consumption,functionName,args:[id],blockNumber})));
  if(results.some(result=>typeof result!=='boolean'))throw Error('Could not verify deal consumption');
  return results.every(result=>!result);
}

// Supply a client with CCIP off; this adapter only trusts on-chain records.
function sepoliaReaders(client,{exporterName,settlement}){
  const exporter=normalize(exporterName), gate=v.getAddress(settlement);
  const text=(name,key,blockNumber)=>resolve(name,'text',key,blockNumber);
  async function resolve(name,functionName,key,blockNumber){
    const [result]=await client.readContract({address:UNIVERSAL_RESOLVER,abi:resolver,functionName:'resolve',blockNumber,args:[
      v.toHex(packetToBytes(name)),v.encodeFunctionData({abi:record,functionName,args:[namehash(name),key]})
    ]});
    return v.decodeFunctionResult({abi:record,functionName,data:result});
  }
  function assertExporter(name){
    if(name!==exporter)throw Error('Exporter namespace does not match settlement');
  }
  return {
    getChainId:()=>client.getChainId(),
    readPointer(name,at){assertExporter(name);return text(name,POINTER_KEY,at);},
    readDelegate(name,at){
      assertExporter(name);
      return client.readContract({address:gate,abi:close,functionName:'currentDelegate',blockNumber:at});
    },
    async resolveSigner(name,at){
      const result=await resolve(name,'addr',60n,at);
      return v.isAddress(result)?v.getAddress(result):null;
    },
    readEndpoint:(name,at)=>text(name,ENDPOINT_KEY,at)
  };
}

function createSepoliaReader(url){
  return v.createPublicClient({ccipRead:false,transport:v.http(url,{retryCount:0,timeout:12000})});
}

module.exports={UNIVERSAL_RESOLVER,POINTER_KEY,ENDPOINT_KEY,sepoliaReaders,createSepoliaReader,readOpen};
