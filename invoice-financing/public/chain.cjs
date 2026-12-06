const v=require('viem');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const {UNIVERSAL_RESOLVER,POINTER_KEY,ENDPOINT_KEY,sepoliaReaders,createSepoliaReader}=require('./sepolia-agent-reader.cjs');
const proof=v.parseAbi(['function verifyProof(uint256[2],uint256[2][2],uint256[2],uint256[9]) view returns(bool)']);
const transfers=v.parseAbi(['event Transfer(address indexed from,address indexed to,uint256 value)']);

async function verifyOnSepolia(client,p,blockNumber,verifier){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  return client.readContract({address:verifier,abi:proof,functionName:'verifyProof',
    args:[p.a,p.b,p.c,p.signals],blockNumber});
}

async function readWethTransfer(client,{hash,from,to,amount},confirmations=2n){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  if(!v.isHash(hash)||typeof amount!=='bigint'||amount<=0n||amount>MAX_INPUT||
    typeof confirmations!=='bigint'||confirmations<2n)throw Error('Invalid expected WETH transfer');
  from=v.getAddress(from);to=v.getAddress(to);
  if(from===to||from===v.zeroAddress||to===v.zeroAddress)throw Error('Invalid transfer parties');
  const receipt=await client.getTransactionReceipt({hash});
  if(receipt.status!=='success'||receipt.transactionHash.toLowerCase()!==hash.toLowerCase())throw Error('Transfer receipt mismatch');
  if(await client.getBlockNumber()+1n<receipt.blockNumber+confirmations)throw Error('Insufficient transfer confirmations');
  const block=await client.getBlock({blockNumber:receipt.blockNumber});
  if(!v.isHash(receipt.blockHash??'')||block.hash!==receipt.blockHash)throw Error('Transfer receipt is not canonical');
  const records=v.parseEventLogs({abi:transfers,eventName:'Transfer',
    logs:receipt.logs.filter(x=>v.isAddressEqual(x.address,WETH))}).filter(
      x=>v.isAddressEqual(x.args.from,from)&&v.isAddressEqual(x.args.to,to));
  if(records.length!==1||records[0].args.value!==amount)throw Error('WETH transfer mismatch');
  return {hash:receipt.transactionHash,from,to,amount,blockNumber:receipt.blockNumber};
}

module.exports={UNIVERSAL_RESOLVER,POINTER_KEY,ENDPOINT_KEY,sepoliaReaders,createSepoliaReader,verifyOnSepolia,readWethTransfer};
