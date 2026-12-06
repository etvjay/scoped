const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const v = require('viem');
const {sepolia} = require('viem/chains');
const {privateKeyToAccount} = require('viem/accounts');
const blox = require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const gate = v.parseAbi(['function currentDelegate() view returns(address)','function financed(uint256) view returns(bool)','function usedQuote(uint256) view returns(bool)','event Financed(uint256 indexed tag,bytes32 indexed quote,address indexed recipient,uint256 advance)']);
const token = v.parseAbi(['function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)','event Transfer(address indexed from,address indexed to,uint256 value)']);
const hex = x => v.toHex(BigInt(x));
let stage = 'preflight';

async function main() {
  const [file,digest,mode] = process.argv.slice(2);
  assert.ok(file?.startsWith('/') && /^[a-f0-9]{64}$/.test(digest) && ['--check','--send'].includes(mode));
  const raw = fs.readFileSync(file), p = JSON.parse(raw), journal = file+'.receipts.jsonl';
  assert.equal(createHash('sha256').update(raw).digest('hex'),digest);
  assert.ok(!fs.existsSync(journal),'Existing journal; reconcile manually');
  const {controller,governed,weth,usdc} = p.config;
  const transport = v.http('https://ethereum-sepolia-rpc.publicnode.com',{retryCount:0,timeout:16000});
  const c = v.createPublicClient({chain:sepolia,transport});
  assert.equal(p.chainId,sepolia.id);
  assert.equal(await c.getChainId(),p.chainId);
  assert.equal(p.steps.length,7);
  const wallets = new Map(['SEPOLIA_PRIVATE_KEY','BLOXCHAIN_BROADCASTER_KEY'].map(key=>{
    const account=privateKeyToAccount(process.env[key]);
    return [account.address,v.createWalletClient({chain:sepolia,transport,account})];
  }));
  assert.ok(wallets.has(controller)&&wallets.has(p.broadcaster));
  const read = (address,abi,functionName,args,blockNumber)=>c.readContract({address,abi,functionName,args,blockNumber,account:controller});
  const balance = (address,account,at)=>read(address,token,'balanceOf',[account],at);
  const allowance = (account,at)=>read(weth,token,'allowance',[governed,account],at);
  const payoutBefore=BigInt(p.usdcBefore), input=BigInt(p.amountIn), advance=BigInt(p.advance);
  const record = event=>{
    const line=JSON.stringify({...event,checkedAt:new Date().toISOString()},(_,x)=>typeof x==='bigint'?String(x):x);
    fs.appendFileSync(journal,line+'\n');console.log(line);
  };
  const state = async (step,at)=>{
    const delegate=step<3?p.agentA:step===3?v.zeroAddress:p.agentB;
    const consumed=step>=6;
    const [actual,w,u,f,q,a]=await Promise.all([
      read(p.gate,gate,'currentDelegate',[],at),balance(weth,governed,at),balance(usdc,controller,at),
      read(p.gate,gate,'financed',[BigInt(p.tag)],at),read(p.gate,gate,'usedQuote',[BigInt(p.quoteNonce)],at),
      allowance(p.lender,at)
    ]);
    assert.equal(actual,delegate);assert.equal(w,step>=2&&step<6?input:0n);
    assert.equal(u,payoutBefore+(consumed?advance:0n));assert.equal(f,consumed);assert.equal(q,consumed);assert.equal(a,0n);
    assert.equal(await allowance(p.gate,at),consumed?0n:input);
    return {delegate,lenderWeth:w,exporterUsdc:u,financed:f,usedQuote:q,unauthorizedAllowance:a};
  };
  const asCall=s=>({from:s.from,to:s.to,input:s.data,nonce:hex(s.nonce),value:hex(s.value),gas:hex(s.gas),
    maxFeePerGas:hex(s.maxFeePerGas),maxPriorityFeePerGas:hex(s.maxPriorityFeePerGas)});
  const simulate=async (steps,head)=>{
    const views=steps.filter(s=>s.bloxId).map(s=>({from:controller,to:governed,
      input:v.encodeFunctionData({abi:blox,functionName:'getTransaction',args:[BigInt(s.bloxId)]}),
      gas:hex(2_000_000),maxFeePerGas:hex(s.maxFeePerGas),maxPriorityFeePerGas:hex(s.maxPriorityFeePerGas)}));
    const [result]=await c.request({method:'eth_simulateV1',params:[{blockStateCalls:[{calls:[...steps.map(asCall),...views]}],validation:true},hex(head.number)]});
    assert.equal(result.calls.length,steps.length+views.length);
    for(const [i,s] of steps.entries()){
      const r=result.calls[i];assert.equal(r.status,s.revert?'0x0':'0x1',`simulation step ${i+1}`);
      if(s.revert)assert.equal((r.error?.data??r.returnData).toLowerCase(),s.revert.toLowerCase());
    }
    for(const [i,s] of steps.filter(s=>s.bloxId).entries()){
      const r=result.calls[steps.length+i];assert.equal(r.status,'0x1');
      const observed=v.decodeFunctionResult({abi:blox,functionName:'getTransaction',data:r.returnData});
      assert.equal(observed.status,s.bloxStatus);if(s.resultHash)assert.equal(observed.resultHash,s.resultHash);
    }
  };
  const initial=await c.getBlock();
  assert.ok(initial.timestamp+600n<BigInt(p.deadline));
  await state(0,initial.number);
  for(const [address] of wallets){
    const first=p.steps.find(s=>s.from===address);
    for(const blockTag of ['latest','pending'])assert.equal(await c.getTransactionCount({address,blockTag}),first.nonce);
    assert.ok(await c.getBalance({address,blockNumber:initial.number})>=BigInt(p.budgets[address]));
  }
  await simulate(p.steps,initial);
  console.log(JSON.stringify({stage,block:String(initial.number),digest,outcome:'ordered simulation matched'}));
  if(mode==='--check')return;
  fs.writeFileSync(journal,'',{flag:'wx',mode:0o600});
  for(const [i,s] of p.steps.entries()){
    const step=i+1;stage=`step ${step}: ${s.name}`;
    const head=await c.getBlock();
    assert.ok(head.timestamp+120n<BigInt(p.deadline));
    assert.ok(head.baseFeePerGas+BigInt(s.maxPriorityFeePerGas)<=BigInt(s.maxFeePerGas));
    for(const blockTag of ['latest','pending'])assert.equal(await c.getTransactionCount({address:s.from,blockTag}),s.nonce);
    await state(i,head.number);
    await simulate(p.steps.slice(i),head);
    const beforeWrap=step===1?await balance(weth,controller,head.number):undefined;
    const expected={to:s.to,data:s.data,value:BigInt(s.value),nonce:s.nonce,gas:BigInt(s.gas),
      maxFeePerGas:BigInt(s.maxFeePerGas),maxPriorityFeePerGas:BigInt(s.maxPriorityFeePerGas)};
    record({step,state:'attempt',nonce:s.nonce});
    const hash=await wallets.get(s.from).sendTransaction(expected);
    record({step,state:'submitted',hash});
    const receipt=await c.waitForTransactionReceipt({hash,timeout:75000,checkReplacement:false});
    const mined=await c.getTransaction({hash}), at=receipt.blockNumber;
    assert.equal(receipt.status,s.revert?'reverted':'success');
    assert.equal(v.getAddress(mined.from),s.from);assert.equal(v.getAddress(mined.to),s.to);
    assert.equal(mined.nonce,s.nonce);assert.equal(mined.input,s.data);assert.equal(mined.value,expected.value);
    const observed=await state(step,at);
    if(step===1)assert.equal(await balance(weth,controller,at)-beforeWrap,input);
    if(s.bloxId){
      const r=await read(governed,blox,'getTransaction',[BigInt(s.bloxId)],at);
      assert.equal(r.status,s.bloxStatus);if(s.resultHash)assert.equal(r.resultHash,s.resultHash);
      Object.assign(observed,{bloxId:s.bloxId,bloxStatus:r.status,resultHash:r.resultHash});
    }
    if(step===6){
      const event=v.parseEventLogs({abi:gate,eventName:'Financed',logs:receipt.logs}).find(x=>v.getAddress(x.address)===p.gate);
      assert.ok(event);assert.deepEqual(event.args,{tag:BigInt(p.tag),quote:p.quoteDigest,recipient:controller,advance});
      const credit=v.parseEventLogs({abi:token,eventName:'Transfer',logs:receipt.logs}).find(x=>
        v.getAddress(x.address)===usdc&&x.args.from===p.gate&&x.args.to===controller&&x.args.value===advance);
      assert.ok(credit);
      observed.payoutRaw=advance;
    }
    record({step,state:'verified',hash,block:at,receipt:receipt.status,feeWei:receipt.gasUsed*receipt.effectiveGasPrice,...observed});
  }
}

main().catch(e=>{console.error(`${stage}: ${e.name}. Stop and reconcile the journal and live state before sending anything else.`);process.exitCode=1;});
