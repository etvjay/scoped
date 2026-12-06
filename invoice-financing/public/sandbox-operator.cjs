const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {isAbsolute}=require('node:path');
const {readFileSync}=require('node:fs');
const {WETH,openBudget}=require('./funding.cjs');
const {createSepoliaReader}=require('./chain.cjs');
const {openDealStore}=require('./deal-store.cjs');
const {openCloseJournal}=require('./close-journal.cjs');
const {openPairingStore}=require('./pairing-workflow.cjs');
const {createPairingLookup}=require('./pairing.cjs');
const {createSandboxRuntime}=require('./sandbox-runtime.cjs');
const {registrationDigest:writeEnvelopeDigest}=require('./registrar-worker.cjs');

function treasuryDigest({dealId,step}){
  return v.keccak256(v.encodeAbiParameters(v.parseAbiParameters('string,string,bytes32'),
    ['invoice-sandbox-funding-v1',dealId,writeEnvelopeDigest(step)]));
}

function configuredTreasury({key,treasury,approved=[]}){
  if(typeof key!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(key))throw Error('Invalid treasury signer');
  const account=privateKeyToAccount(key);
  if(!v.isAddressEqual(account.address,treasury))throw Error('Invalid treasury signer');
  if(!Array.isArray(approved)||approved.some(x=>!v.isHash(x)))throw Error('Invalid funding approval digest');
  const exact=new Set(approved.map(x=>x.toLowerCase()));
  return {
    authorize:payload=>exact.has(treasuryDigest(payload)),
    async sign({stage,from,to,value,data,chainId,nonce,gas,maxFeePerGas,maxPriorityFeePerGas}){
      if(stage!=='fund_sandbox'||chainId!==11155111||value!==0n||
        !v.isAddressEqual(from,account.address)||!v.isAddressEqual(to,WETH))throw Error('Funding outside treasury scope');
      return account.signTransaction({type:'eip1559',to,value,data,chainId,nonce,gas,maxFeePerGas,maxPriorityFeePerGas});
    }
  };
}

function readDeployment(file,dealId){
  if(!isAbsolute(file??''))throw Error('Expected an absolute recovery record path');
  const {dealId:saved,hash,step}=JSON.parse(readFileSync(file,'utf8'));
  if(saved!==dealId||!v.isHash(hash)||step?.stage!=='deploy_sandbox_recovery')throw Error('Invalid recovery record');
  for(const key of ['value','gas','maxFeePerGas','maxPriorityFeePerGas','maxCost']){
    if(typeof step[key]!=='string'||!/^(0|[1-9][0-9]{0,77})$/.test(step[key]))throw Error('Invalid recovery envelope');
    step[key]=BigInt(step[key]);
  }
  return {hash,step};
}

async function main([action,dealId,hash,...extra]){
  if(!['preview','fund','reconcile','spend','reclaim'].includes(action)||
    typeof dealId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(dealId)||extra.length||
    (action==='reclaim'?!v.isHash(hash??''):hash!==undefined))throw Error('Invalid sandbox operator arguments');
  const {SEPOLIA_RPC_URL,INVOICE_SANDBOX_BUDGET_DB,INVOICE_SANDBOX_TREASURY,INVOICE_SANDBOX_CAP,
    INVOICE_SANDBOX_COOLDOWN,INVOICE_SANDBOX_KEEPER,INVOICE_SANDBOX_TREASURY_KEY,INVOICE_SANDBOX_APPROVED_DIGESTS,
    INVOICE_RECOVERY_RECORD,INVOICE_DEAL_DB,INVOICE_CLOSE_DB,INVOICE_PAIR_DB,INVOICE_REGISTRAR_ADDRESS}=process.env;
  if(!SEPOLIA_RPC_URL||new URL(SEPOLIA_RPC_URL).protocol!=='https:')throw Error('Expected HTTPS Sepolia RPC');
  const client=createSepoliaReader(SEPOLIA_RPC_URL);
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const custody=action==='fund'?configuredTreasury({key:INVOICE_SANDBOX_TREASURY_KEY,
    treasury:v.getAddress(INVOICE_SANDBOX_TREASURY),approved:INVOICE_SANDBOX_APPROVED_DIGESTS?.split(',')}):{};
  const resources=[];
  try{
    const deals=openDealStore(INVOICE_DEAL_DB);resources.push(deals);
    const journal=openCloseJournal(INVOICE_CLOSE_DB);resources.push(journal);
    const pairs=openPairingStore(INVOICE_PAIR_DB);resources.push(pairs);
    const budget=openBudget({file:INVOICE_SANDBOX_BUDGET_DB,treasury:INVOICE_SANDBOX_TREASURY,
      cap:BigInt(INVOICE_SANDBOX_CAP),cooldownSeconds:Number(INVOICE_SANDBOX_COOLDOWN)});resources.push(budget);
    const lookupPairing=createPairingLookup({client,registrar:v.getAddress(INVOICE_REGISTRAR_ADDRESS),
      artifact:require('../../out/TenantClose.sol/TenantClose.json'),getRecord:id=>pairs.getRecord(id)});
    const runtime=createSandboxRuntime({client,budget,deals,journal,lookupPairing,keeper:v.getAddress(INVOICE_SANDBOX_KEEPER),
      artifact:require('../../out/SandboxRecovery.sol/SandboxRecovery.json'),
      getDeployment:id=>readDeployment(INVOICE_RECOVERY_RECORD,id),...custody,
      limits:{maxFeePerGas:100000000n,maxPriorityFeePerGas:1000000n,maxCost:100000000000000n}});
    let result;
    switch(action){
      case 'preview':{
        const {row,step}=await runtime.preview(dealId);
        result={state:row.state,amount:row.amount,expiresAt:row.expiresAt,network:'Sepolia',
          digest:treasuryDigest({dealId,step}),step};
        break;
      }
      case 'fund':result=await runtime.fund(dealId);break;
      case 'reconcile':result=await runtime.reconcile(dealId);break;
      case 'spend':result=await runtime.reconcileSpend(dealId);break;
      case 'reclaim':result=await runtime.reconcileReclaim(dealId,hash.toLowerCase());break;
    }
    console.log(JSON.stringify(result,(_,x)=>typeof x==='bigint'?String(x):x,2));
  }finally{resources.reverse().forEach(resource=>resource.close());}
}

if(require.main===module)main(process.argv.slice(2)).catch(()=>{
  console.error('Sandbox action unavailable. Check the approved envelope, recovery record, and local configuration.');
  process.exitCode=1;
});
module.exports={configuredTreasury,treasuryDigest};
