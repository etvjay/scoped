const {readFileSync,writeFileSync}=require('node:fs');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {fundWallets,sendStagedBundle}=require('./release-execute.cjs');

const RPC='https://ethereum-sepolia-rpc.publicnode.com';
const OWNER_ENV='/root/.agentic-testnet-LHPyjZ/signers.env';

function parseEnvFile(path){
  const env={};
  for(const line of readFileSync(path,'utf8').split('\n')){
    const m=line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if(m)env[m[1]]=m[2].trim();
  }
  return env;
}

function client(){
  return v.createPublicClient({chain:v.sepolia,transport:v.http(RPC)});
}

async function main(){
  const [,,command,releaseDir,...rest]=process.argv;
  const dry=rest.includes('--dry');
  if(!releaseDir)throw Error('Usage: release-run.cjs <fund|stage-a> <releaseDir> [bundle.json] [--dry]');
  const keys=parseEnvFile(releaseDir+'/keys.env');
  const accounts=new Map();
  for(const [name,key] of Object.entries(keys)){
    if(!/^0x[0-9a-fA-F]{64}$/.test(key))throw Error('Bad key material for '+name);
    accounts.set(privateKeyToAccount(key).address.toLowerCase(),{name,key});
  }
  const c=client();
  if(await c.getChainId()!==11155111)throw Error('Expected Sepolia');
  if(command==='fund'){
    const ownerKey=parseEnvFile(OWNER_ENV).SEPOLIA_PRIVATE_KEY;
    if(!/^0x[0-9a-fA-F]{64}$/.test(ownerKey))throw Error('Bad owner key material');
    const owner=privateKeyToAccount(ownerKey);
    // Wei per role. Funded well inside the staged worst-case ceilings presented
    // for this release (BYO solo 0.205, sandbox exporter 0.0051, lender owner 0.2).
    const amounts={BYO_EXPORTER:'10000000000000000',BYO_BROADCASTER:'20000000000000000',
      BYO_DELEGATE_A:'6000000000000000',BYO_DELEGATE_B:'6000000000000000',BYO_RECOVERY:'1000000000000000',
      SBX_EXPORTER:'5100000000000000',SBX_LENDER_OWNER:'10000000000000000',SBX_BROADCASTER:'20000000000000000',
      SBX_TREASURY:'500000000000000',SBX_KEEPER:'1000000000000000',SBX_RECOVERY:'1000000000000000'};
    const transfers=Object.entries(amounts).map(([name,hex])=>{
      const entry=[...accounts.entries()].find(([,a])=>a.name===name);
      if(!entry)throw Error('No wallet for '+name);
      return {address:v.getAddress(entry[0]),amountWei:BigInt(hex)};
    });
    if(dry){
      let total=0n;
      for(const t of transfers){console.log(t.address,t.amountWei);total+=t.amountWei;}
      console.log('total wei',total);
      return;
    }
    const results=await fundWallets({client:c,from:owner,transfers});
    const out=releaseDir+'/funding.json';
    writeFileSync(out,JSON.stringify(results.map(r=>({
      address:r.address,amountWei:String(r.amountWei),status:r.status,
      hash:r.hash,blockNumber:r.blockNumber,balanceWei:String(r.balanceWei)})),null,1),{mode:0o600});
    console.log(JSON.stringify(results.map(r=>({address:r.address,amountWei:String(r.amountWei),status:r.status,hash:r.hash})),null,1));
    return;
  }
  if(command==='stage-a'){
    const [bundle]=rest.filter(x=>!x.startsWith('--'));
    if(!bundle)throw Error('stage-a needs the staged bundle JSON path');
    const {steps}=JSON.parse(readFileSync(bundle,'utf8'));
    if(dry){
      for(const s of steps)console.log(s.stage,s.from,s.nonce,s.gas,s.maxCost,s.digest);
      return;
    }
    const results=await sendStagedBundle({client:c,steps,keysEnv:keys,out:releaseDir+'/stage-a-receipts.json'});
    console.log(JSON.stringify(results,null,1));
    return;
  }
  throw Error('Unknown command '+command);
}

main().catch(e=>{console.error('ERROR:',e.message);process.exit(1);});
