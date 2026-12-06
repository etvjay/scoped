const {createHash}=require('node:crypto');

async function main([mode,name,flag,...extra]) {
  if (['pay-hedera','submit-tachi'].includes(mode)&&name&&!extra.length) {
    if (!require('node:path').isAbsolute(name)) { console.error('Supply an absolute configuration path.'); return 2; }
    const config=JSON.parse(await require('node:fs/promises').readFile(name,'utf8'));
    const emit=event=>console.log(JSON.stringify(event));
    if (mode==='pay-hedera') await require('./pay-hedera.cjs').payHedera(config,flag,{emit});
    else await require('./submit-tachi.cjs').runTachi(config,flag,emit);
    return 0;
  }
  if (mode==='plan-sepolia' && name && flag && !extra.length) {
    const rpc=process.env.SEPOLIA_RPC_URL;
    if (!rpc || !require('node:path').isAbsolute(flag)) {
      console.error('Set SEPOLIA_RPC_URL and supply an absolute configuration path.');
      return 2;
    }
    const {createPublicClient,http}=await import('viem');
    const {sepolia}=await import('viem/chains');
    const {buildPlan}=require('./sponsor-plans.cjs');
    const config=JSON.parse(await require('node:fs/promises').readFile(flag,'utf8'));
    const client=createPublicClient({chain:sepolia,transport:http(rpc,{retryCount:0,timeout:15000})});
    console.log(JSON.stringify(await buildPlan(client,name,config)));
    return 0;
  }
  if (mode==='submit-sepolia' && name && !extra.length) {
    const {readFile}=require('node:fs/promises');
    const {isAbsolute}=require('node:path');
    const {getAddress,createPublicClient,createWalletClient,http}=await import('viem');
    const {privateKeyToAccount}=await import('viem/accounts');
    const {sepolia}=await import('viem/chains');
    let plan;
    try {
      if (!isAbsolute(name)) throw new Error();
      const {from,to,data,value,gas,maxFeePerGas,maxPriorityFeePerGas,nonce}=JSON.parse(await readFile(name,'utf8'));
      const decimal=s=>{
        if (typeof s!=='string'||!/^\d{1,78}$/.test(s)) throw new Error();
        return BigInt(s).toString();
      };
      if (!/^0x(?:[a-f0-9]{2}){4,}$/i.test(data)||!Number.isSafeInteger(nonce)||nonce<0) throw new Error();
      plan={chainId:sepolia.id,from:getAddress(from),to:getAddress(to),data,
        value:decimal(value),gas:decimal(gas),maxFeePerGas:decimal(maxFeePerGas),
        maxPriorityFeePerGas:decimal(maxPriorityFeePerGas),nonce};
      if (BigInt(plan.gas)===0n||BigInt(plan.maxFeePerGas)===0n||
          BigInt(plan.maxPriorityFeePerGas)>BigInt(plan.maxFeePerGas)) throw new Error();
    } catch { console.error('Invalid Sepolia transaction plan.'); return 2; }
    const digest=createHash('sha256').update(JSON.stringify(plan)).digest('hex');
    if (!flag) {
      console.log(JSON.stringify({state:'approval-required',plan,digest,
        maxCostWei:(BigInt(plan.value)+BigInt(plan.gas)*BigInt(plan.maxFeePerGas)).toString()}));
      return 0;
    }
    if (flag!=='--approve='+digest) { console.error('Approval digest does not match the plan.'); return 2; }
    const {SEPOLIA_RPC_URL:rpc,SEPOLIA_PRIVATE_KEY:key}=process.env;
    if (!rpc||!/^0x[a-f0-9]{64}$/i.test(key??'')) {
      console.error('Set SEPOLIA_RPC_URL and SEPOLIA_PRIVATE_KEY.'); return 2;
    }
    try {
      const account=privateKeyToAccount(key);
      if (account.address!==plan.from) { console.error('Signer does not match the plan.'); return 2; }
      const transport=http(rpc,{retryCount:0,timeout:8000});
      const publicClient=createPublicClient({chain:sepolia,transport});
      const wallet=createWalletClient({account,chain:sepolia,transport});
      const {submitSepolia}=require('./submit-sepolia.cjs');
      await submitSepolia({publicClient,wallet,request:{...plan,value:BigInt(plan.value),
        gas:BigInt(plan.gas),maxFeePerGas:BigInt(plan.maxFeePerGas),
        maxPriorityFeePerGas:BigInt(plan.maxPriorityFeePerGas)},
        emit:event=>console.log(JSON.stringify(event))});
      return 0;
    } catch {
      console.error('Submission or confirmation failed. Inspect the sender nonce and any emitted hash before retrying.');
      return 1;
    }
  }
  if (mode==='watch-sepolia' && /^0x[0-9a-fA-F]{64}$/.test(name ?? '') && !flag && !extra.length) {
    const rpc=process.env.SEPOLIA_RPC_URL;
    if (!rpc) { console.error('Set SEPOLIA_RPC_URL to watch a receipt.'); return 2; }
    const {createPublicClient,http}=await import('viem');
    const {sepolia}=await import('viem/chains');
    const client=createPublicClient({chain:sepolia,transport:http(rpc,{retryCount:0,timeout:8000})});
    const emit=(state,details={})=>console.log(JSON.stringify({mode:'read-only',step:'sepolia',
      state,chainId:sepolia.id,transactionId:name,explorer:'https://sepolia.etherscan.io/tx/'+name,...details}));
    try {
      if (await client.getChainId()!==sepolia.id) { console.error('RPC is not Ethereum Sepolia.'); return 1; }
      emit('watching');
      const receipt=await client.waitForTransactionReceipt({hash:name,timeout:60000,checkReplacement:false});
      emit(receipt.status,{block:receipt.blockNumber.toString(),contractAddress:receipt.contractAddress});
      return receipt.status==='success'?0:1;
    } catch {
      emit('unverified');
      return 1;
    }
  }
  if (mode==='preflight'&&name&&!flag&&!extra.length) {
    const rpc=process.env.SEPOLIA_RPC_URL;
    if (!rpc) { console.error('Set SEPOLIA_RPC_URL for read-only preflight.'); return 2; }
    const {createPublicClient,http}=await import('viem');
    const {sepolia}=await import('viem/chains');
    const {normalize}=await import('viem/ens');
    let normalized;
    try { normalized=normalize(name); } catch {}
    if (!normalized?.endsWith('.eth')) { console.error('Expected an .eth name'); return 2; }
    const client=createPublicClient({chain:sepolia,transport:http(rpc,{retryCount:0,timeout:8000})});
    try {
      if (await client.getChainId()!==sepolia.id) {
        console.error('RPC is not Ethereum Sepolia.'); return 1;
      }
      const resolved=await client.getEnsAddress({name:normalized});
      const [endpoint,payment]=resolved?await Promise.all(['url','agent.payment'].map(
        key=>client.getEnsText({name:normalized,key})
      )):[null,null];
      console.log(JSON.stringify({mode:'read-only',step:'ens',chainId:sepolia.id,name:normalized,resolved,endpoint,payment}));
      return resolved?0:1;
    } catch {
      console.error('Sepolia ENS preflight failed. Check RPC access and the name.');
      return 1;
    }
  }
  if (mode!=='demo'||!name||extra.length||(flag&&flag!=='--deny')) {
    console.error('Usage: node scripts/pay-agent.cjs demo <name.eth> [--deny] | preflight <name.eth> | watch-sepolia <tx-hash> | plan-sepolia <uniswap|bloxchain-mint> <absolute-config.json> | submit-sepolia <absolute-plan.json> [--approve=<digest>].');
    console.error('Also: pay-hedera | submit-tachi <absolute-config.json> [--approve=<digest>].');
    return 2;
  }
  const {normalize}=await import('viem/ens');
  const normalized=normalize(name);
  if (!normalized.endsWith('.eth')) throw new Error('Expected an .eth name');
  const emit=(step,state,data={})=>console.log(JSON.stringify({mode:'simulated',step,state,...data}));
  emit('ens','completed',{name:normalized,resolution:'fixture'});
  const {CurrencyAmount,Token}=require('@uniswap/sdk-core');
  const asset=new Token(11155111,'0x0000000000000000000000000000000000000001',6);
  const amount=CurrencyAmount.fromRawAmount(asset,'1000').quotient.toString();
  emit('uniswap','completed',{rawAmount:amount,route:'fixture; no quote or swap'});
  const catalog=require('@bloxchain/contracts/official-deployed-addresses.json');
  const allowed=flag!=='--deny'&&Object.keys(catalog).length>0&&BigInt(amount)<=1000n;
  emit('bloxchain',allowed?'completed':'denied',{policy:'local fixture; no on-chain enforcement'});
  if (!allowed) return 1;
  const {Hbar}=await import('@hashgraph/sdk');
  const tinybars=Hbar.fromTinybars(1000).toTinybars().toString();
  emit('hedera','completed',{tinybars,settlement:'fixture; no payment'});
  const digest=createHash('sha256').update(JSON.stringify([normalized,amount,tinybars])).digest('hex');
  emit('tachi','completed',{digest,anchor:'local digest only; not anchored'});
  return 0;
}

main(process.argv.slice(2)).then(code=>{process.exitCode=code;}).catch(error=>{
  console.error(error.message); process.exitCode=1;
});
