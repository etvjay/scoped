const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const v = require('viem');
const {sepolia} = require('viem/chains');
const {privateKeyToAccount} = require('viem/accounts');
const abi = require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const gateAbi = v.parseAbi(['function currentDelegate() view returns(address)']);
const ensAbi = v.parseAbi(['function findOwner(string) view returns(address)', 'function getSubregistry(string) view returns(address)']);
const tokenAbi = v.parseAbi(['function allowance(address,address) view returns(uint256)']);

let stage = 'preflight';
async function main() {
  const [file, expected, mode] = process.argv.slice(2);
  assert.ok(file?.startsWith('/') && /^[a-f0-9]{64}$/.test(expected) && ['--check','--send'].includes(mode));
  const body = fs.readFileSync(file);
  assert.equal(createHash('sha256').update(body).digest('hex'), expected);
  const b = JSON.parse(body);
  const transport = v.http('https://ethereum-sepolia-rpc.publicnode.com',{retryCount:0,timeout:12000});
  const client = v.createPublicClient({chain:sepolia,transport});
  const owner = privateKeyToAccount(process.env.SEPOLIA_PRIVATE_KEY);
  const relay = privateKeyToAccount(process.env.BLOXCHAIN_BROADCASTER_KEY);
  const wallets = new Map([owner,relay].map(account=>[account.address,v.createWalletClient({account,chain:sepolia,transport})]));
  assert.equal(b.chainId,sepolia.id);
  assert.equal(await client.getChainId(),sepolia.id);
  assert.equal(owner.address,b.config.controller);
  assert.equal(relay.address,b.broadcaster);
  const journal = file+'.receipts.jsonl';
  assert.ok(!fs.existsSync(journal),'Existing journal: reconcile manually, do not restart');
  const block = await client.getBlock();
  assert.ok(block.timestamp + 600n < BigInt(b.deadline));
  const read = (address,abi,functionName,args=[],blockNumber) =>
    client.readContract({address,abi,functionName,args,account:owner.address,blockNumber});
  const policy = (fn,args,at) => read(b.config.governed,abi,fn,args,at);
  const at = block.number;
  assert.equal(await policy('owner',[],at),owner.address);
  assert.deepEqual(await policy('getBroadcasters',[],at),[relay.address]);
  assert.equal(await policy('getSignerNonce',[owner.address],at),BigInt(b.signerNonce));
  assert.ok(!(await policy('getSupportedRoles',[],at)).includes(b.policy));
  assert.equal(await read(b.config.registry,ensAbi,'findOwner',[b.label],at),owner.address);
  assert.equal(await read(b.config.registry,ensAbi,'getSubregistry',[b.label],at),b.config.subregistry);
  assert.equal(await read(b.config.subregistry,ensAbi,'findOwner',['receivables'],at),b.currentDelegate);
  const offset=b.deploymentHash?1:0;
  if (offset) {
    const prior=fs.readFileSync(b.parentJournal,'utf8').trim().split('\n').map(line=>JSON.parse(line));
    assert.equal(prior.length,3,'Prior journal must contain only the single deployment attempt');
    assert.equal(prior.at(-1).state,'verified');
    assert.equal(prior.at(-1).hash,b.deploymentHash);
    const deployment=await client.getTransactionReceipt({hash:b.deploymentHash});
    assert.equal(deployment.status,'success');
    assert.equal(v.getAddress(deployment.contractAddress),b.gate);
    assert.equal(v.keccak256(await client.getCode({address:b.gate,blockNumber:at})),b.runtimeHash);
    assert.equal(await read(b.gate,gateAbi,'currentDelegate',[],at),b.currentDelegate);
  } else assert.ok(!(await client.getCode({address:b.gate,blockNumber:at})));
  for (const [address] of wallets) {
    const steps = b.steps.filter(s=>s.from===address);
    assert.ok(steps.length);
    for (const blockTag of ['latest','pending'])
      assert.equal(await client.getTransactionCount({address,blockTag}),steps[0].nonce);
    const budget = steps.reduce((sum,s)=>sum+BigInt(s.value)+BigInt(s.gas)*BigInt(s.maxFeePerGas),0n);
    const funding = address===relay.address ? BigInt(b.funding) : 0n;
    assert.ok(await client.getBalance({address,blockNumber:at})+funding>=budget);
  }
  console.log(JSON.stringify({stage,block:String(at),digest:expected}));
  if (mode==='--check') return;
  fs.writeFileSync(journal,'',{flag:'wx',mode:0o600});
  const record = event => {
    const line=JSON.stringify({...event,checkedAt:new Date().toISOString()},(_,x)=>typeof x==='bigint'?String(x):x);
    fs.appendFileSync(journal,line+'\n');
    console.log(line);
  };
  const whitelist = async blockNumber=>{
    assert.deepEqual(await policy('getFunctionWhitelistTargets',[b.close],blockNumber),[b.gate]);
    assert.deepEqual(await policy('getFunctionWhitelistTargets',[b.approve],blockNumber),[b.config.weth]);
  };
  for (const [index,s] of b.steps.entries()) {
    const i=index+offset;
    stage=s.name;
    const latest=await client.getBlock();
    const tx={...(s.to?{to:s.to}:{}),data:s.data,value:BigInt(s.value),gas:BigInt(s.gas),nonce:s.nonce,
      maxFeePerGas:BigInt(s.maxFeePerGas),maxPriorityFeePerGas:BigInt(s.maxPriorityFeePerGas)};
    assert.ok(latest.timestamp+120n<BigInt(b.deadline));
    assert.ok(latest.baseFeePerGas+tx.maxPriorityFeePerGas<=tx.maxFeePerGas);
    for (const blockTag of ['latest','pending'])
      assert.equal(await client.getTransactionCount({address:s.from,blockTag}),s.nonce);
    assert.ok(await client.getBalance({address:s.from})>=tx.value+tx.gas*tx.maxFeePerGas);
    assert.ok(await client.estimateGas({account:s.from,...tx})<=tx.gas);
    const wallet=wallets.get(s.from);
    assert.ok(wallet);
    const beforeRelay=i===1?await client.getBalance({address:relay.address}):undefined;
    record({state:'attempt',step:i+1,name:stage,nonce:s.nonce});
    const hash=await wallet.sendTransaction(tx);
    record({state:'submitted',step:i+1,name:stage,hash});
    const receipt=await client.waitForTransactionReceipt({hash,timeout:60000,checkReplacement:false});
    const blockNumber=receipt.blockNumber;
    const mined=await client.getTransaction({hash});
    assert.equal(receipt.status,'success');
    assert.equal(v.getAddress(mined.from),s.from);
    assert.equal(mined.to?v.getAddress(mined.to):null,s.to?v.getAddress(s.to):null);
    assert.equal(mined.nonce,s.nonce);
    assert.equal(mined.input,s.data);
    assert.equal(mined.value,tx.value);
    const state={};
    if (s.bloxId) {
      const r=await policy('getTransaction',[BigInt(s.bloxId)],blockNumber);
      assert.equal(r.status,5);
      assert.equal(r.params.operationType,s.bloxOperation);
      state.bloxId=r.txId;
      state.bloxStatus=r.status;
    }
    if (i===0) {
      assert.equal(v.getAddress(receipt.contractAddress),b.gate);
      assert.equal(v.keccak256(await client.getCode({address:b.gate,blockNumber})),b.runtimeHash);
      assert.equal(await read(b.gate,gateAbi,'currentDelegate',[],blockNumber),b.currentDelegate);
      Object.assign(state,{address:b.gate,runtimeHash:b.runtimeHash,delegate:b.currentDelegate});
    } else if(i===1) {
      assert.equal(await client.getBalance({address:relay.address,blockNumber})-beforeRelay,tx.value);
      state.funded=tx.value;
    } else if (i===2) {
      await whitelist(blockNumber);
      state.whitelist=[b.gate,b.config.weth];
    } else if (i===3) {
      assert.deepEqual(await policy('getWalletRoles',[b.agent],blockNumber),[b.policy]);
      const p=(await policy('getActiveRolePermissions',[b.policy],blockNumber))
        .map(x=>[x.functionSelector,x.grantedActionsBitmap,x.handlerForSelectors]);
      assert.deepEqual(p.sort(),[[b.close,8,[b.close]],[b.relay,8,[b.close]]].sort());
      state.agent=b.agent;
      state.permissions=p;
    } else if(i===4) {
      const amount=await read(b.config.weth,tokenAbi,'allowance',[b.config.governed,b.gate],blockNumber);
      assert.equal(amount,BigInt(b.config.maxInput));
      state.allowance=amount;
    }
    record({state:'verified',step:i+1,name:stage,hash,block:blockNumber,feeWei:receipt.gasUsed*receipt.effectiveGasPrice,...state});
  }
}
main().catch(e=>{
  console.error(`${stage}: ${e.name}. Stop and reconcile the journal, receipt and nonce before any further send.`);
  process.exitCode=1;
});
