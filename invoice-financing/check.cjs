const {createPublicClient,http,parseAbi}=require('viem');
const {sepolia}=require('viem/chains');
const {normalize}=require('viem/ens');

const registry='0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4';
const account='0x897fd9DE50d26810109B993024a6443Cf5D4A86C';
const router='0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E';
const abi=parseAbi([
  'function findOwner(string label) view returns (address)',
  'function getSubregistry(string label) view returns (address)'
]);
const zero=/^0x0{40}$/;

async function inspect(client,label) {
  if (await client.getChainId()!==11155111) throw new Error('Expected Sepolia');
  const blockNumber=await client.getBlockNumber();
  const deployed=async address=>Boolean((await client.getCode({address,blockNumber}))?.length>2);
  const [ensRegistry,bloxchainAccount,swapRouter]=await Promise.all([registry,account,router].map(deployed));
  const status={blockNumber:String(blockNumber),ensRegistry,bloxchainAccount,swapRouter};
  if (label && ensRegistry) {
    label=normalize(label);
    if (label.includes('.')) throw new Error('Pass the exporter label without .eth');
    const read=(address,functionName,arg)=>client.readContract({address,functionName,abi,args:[arg],blockNumber});
    const [owner,subregistry]=await Promise.all([
      read(registry,'findOwner',label),read(registry,'getSubregistry',label)
    ]);
    const delegate=zero.test(subregistry)?null:await read(subregistry,'findOwner','receivables');
    status.exporter={label,owner,subregistry,delegate};
  }
  return status;
}

if (require.main===module) {
  const rpc=process.env.SEPOLIA_RPC_URL;
  if (!rpc) { console.error('Set SEPOLIA_RPC_URL'); process.exitCode=2; }
  else inspect(createPublicClient({chain:sepolia,transport:http(rpc,{retryCount:0,timeout:10000})}),
    process.argv[2]).then(status=>{
    console.log(JSON.stringify(status));
    if (!status.ensRegistry||!status.bloxchainAccount||!status.swapRouter||
        (status.exporter&&(!status.exporter.delegate||zero.test(status.exporter.delegate)||
          zero.test(status.exporter.owner)))) process.exitCode=1;
  }).catch(()=>{console.error('Sepolia readiness check failed');process.exitCode=1;});
}
module.exports={inspect};
