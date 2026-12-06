const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash, randomBytes} = require('node:crypto');
const v = require('viem');
const {privateKeyToAccount} = require('viem/accounts');
const {fixture,prove} = require('./proof.cjs');
const blox = require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const gateAbi = require('../out/InvoiceClose.sol/InvoiceClose.json').abi;
const ens = v.parseAbi(['function findOwner(string) view returns(address)','function findTokenId(string) view returns(uint256)','function findExpiry(string) view returns(uint64)','function unregister(uint256)','function register(string,address,address,address,uint256,uint64) returns(uint256)']);
const token = v.parseAbi(['function deposit() payable','function transfer(address,uint256) returns(bool)','function approve(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)']);
const verifier = v.parseAbi(['function verifyProof(uint256[2],uint256[2][2],uint256[2],uint256[9]) view returns(bool)']);
const quoter = v.parseAbi(['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns(uint256,uint160,uint32,uint256)']);
const error = v.parseAbi(['error Denied()','error SignerNotAuthorized(address)']);
const sig = name => v.toFunctionSelector(blox.find(x=>x.type==='function'&&x.name===name));
const encode = (abi,functionName,args=[])=>v.encodeFunctionData({abi,functionName,args});
const decode = (abi,functionName,r)=>v.decodeFunctionResult({abi,functionName,data:r.returnData});
const selector = v.toFunctionSelector;
const hash = s=>v.keccak256(v.toHex(s));
const json = x=>JSON.stringify(x,(_,y)=>typeof y==='bigint'?String(y):y,2)+'\n';
const rpc='https://ethereum-sepolia-rpc.publicnode.com';
let stage='preflight';

async function main(){
  const [setupPath,out]=process.argv.slice(2);
  assert.ok(setupPath?.startsWith('/')&&out?.startsWith('/root/.invoice-')&&!fs.existsSync(out));
  const b=JSON.parse(fs.readFileSync(setupPath)),{gate,broadcaster,config}=b;
  const {controller,governed,weth,usdc,subregistry,fee}=config;
  const accounts=['SEPOLIA_PRIVATE_KEY','INVOICE_AGENT_A_PRIVATE_KEY','INVOICE_AGENT_B_PRIVATE_KEY','INVOICE_LENDER_AGENT_KEY'].map(k=>privateKeyToAccount(process.env[k]));
  const [owner,agentA,agentB,lender]=accounts;
  assert.equal(owner.address,controller);assert.equal(agentA.address,b.currentDelegate);assert.equal(lender.address,b.agent);
  const c=v.createPublicClient({transport:v.http(rpc,{retryCount:0,timeout:18000})});
  assert.equal(await c.getChainId(),11155111);
  const block=await c.getBlock(),blockNumber=block.number;
  const read=(address,abi,functionName,args=[])=>c.readContract({address,abi,functionName,args,account:controller,blockNumber});
  const gasFee=10_000_000n, tip=100_000n, amountIn=BigInt(config.maxInput), advance=1_000_000n;
  assert.ok(block.baseFeePerGas+tip<gasFee);
  const ids={};
  for(const address of [controller,broadcaster]){
    ids[address]=await c.getTransactionCount({address,blockNumber});
    assert.equal(ids[address],await c.getTransactionCount({address,blockTag:'pending'}));
  }
  const [delegate,childId,expiry,business,available,allowance,agentAllowance,usdcBefore,lenderUsdcBefore,nonce,quote,code,history]=await Promise.all([
    read(gate,gateAbi,'currentDelegate'),read(subregistry,ens,'findTokenId',['receivables']),read(subregistry,ens,'findExpiry',['receivables']),
    read(gate,gateAbi,'business'),read(weth,token,'balanceOf',[governed]),read(weth,token,'allowance',[governed,gate]),read(weth,token,'allowance',[governed,lender.address]),
    read(usdc,token,'balanceOf',[controller]),read(usdc,token,'balanceOf',[governed]),read(governed,blox,'getSignerNonce',[lender.address]),
    c.simulateContract({address:'0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3',abi:quoter,functionName:'quoteExactInputSingle',
      args:[{tokenIn:weth,tokenOut:usdc,amountIn,fee,sqrtPriceLimitX96:0n}],blockNumber}),
    c.getCode({address:gate,blockNumber}),read(governed,blox,'getTransactionHistory',[1n,100n])
  ]);
  assert.equal(v.keccak256(code),b.runtimeHash);
  assert.equal(delegate,agentA.address);assert.equal(available,0n);assert.equal(allowance,amountIn);assert.equal(agentAllowance,0n);
  assert.deepEqual(history.map(x=>x.status),[5,5,5]);assert.equal(nonce,0n);
  assert.ok(quote.result[0]>advance);assert.ok(expiry>block.timestamp+7200n);
  stage='prepare and verify invoice proof';
  const quoteNonce=BigInt(v.toHex(randomBytes(16))),deadline=block.timestamp+7200n;
  const terms={amountIn,advance,recipient:controller,deadline,nonce:quoteNonce};
  const digest=await read(gate,gateAbi,'quoteDigest',[terms]);
  const input=await fixture({invoiceId:BigInt(v.toHex(randomBytes(16))),face:200000000n,business,asset:BigInt(usdc),advance,quote:digest,secret:Buffer.alloc(32,12)});
  const {solidity:p}=await prove(process.env.INVOICE_PROOF_DIR,input);
  const proof={a:p.a.map(BigInt),b:p.b.map(r=>r.map(BigInt)),c:p.c.map(BigInt),signals:p.signals.map(BigInt)};
  const tag=proof.signals[0];
  assert.equal(await read(config.verifier,verifier,'verifyProof',[proof.a,proof.b,proof.c,proof.signals]),true);
  assert.equal(await read(gate,gateAbi,'financed',[tag]),false);
  assert.equal(await read(gate,gateAbi,'usedQuote',[quoteNonce]),false);
  const accept=await read(gate,gateAbi,'acceptanceDigest',[digest,tag]);
  const sign=async (account,hash)=>{const {r,s,v:recovery}=v.parseSignature(await account.sign({hash}));return {r,s,v:Number(recovery)};};
  const lenderSignature=await sign(owner,digest);
  const closeArgs=async agent=>[terms,lenderSignature,await sign(agent,accept),proof];
  const metaFunction='generateUnsignedMetaTransactionForNew', handler='requestAndApproveExecution';
  const F={maxFeePerGas:v.toHex(gasFee),maxPriorityFeePerGas:v.toHex(tip)},hex=x=>v.toHex(BigInt(x));
  const steps=[],outerNonces={...ids};
  const push=(name,from,to,data,value=0n)=>steps.push({name,from,to,data,value,nonce:outerNonces[from]++,gas:25_000_000n,maxFeePerGas:gasFee,maxPriorityFeePerGas:tip});
  const tx=s=>({from:s.from,to:s.to,input:s.data,value:hex(s.value),nonce:hex(s.nonce),gas:hex(s.gas),...F});
  const view=(to,abi,fn,args=[])=>({from:controller,to,input:encode(abi,fn,args),gas:hex(2_000_000),...F});
  const simulate=async (writes,views=[])=>{
    const res=await c.request({method:'eth_simulateV1',params:[{blockStateCalls:[{calls:[...writes.map(tx),...views]}],validation:true},hex(blockNumber)]});
    const calls=res[0].calls;
    assert.equal(calls.length,writes.length+views.length);
    calls.forEach((r,i)=>assert.equal(r.status,i<writes.length&&writes[i].revert?'0x0':'0x1',`unexpected simulation status at call ${i} (${r.returnData?.slice(0,10)})`));
    return calls;
  };
  // Tighten each cap before appending the next step so the simulator checks real balances.
  const add=async (...args)=>{
    push(...args);
    const i=steps.length-1;
    const r=(await simulate(steps))[i];
    steps[i].gasUsed=BigInt(r.gasUsed);
    steps[i].gas=steps[i].gasUsed*145n/100n;
  };
  stage='rehearse funding and ENS rotation';
  await add('Wrap test ETH',controller,weth,encode(token,'deposit'),amountIn);
  await add('Fund Bloxchain with WETH',controller,weth,encode(token,'transfer',[governed,amountIn]));
  await add('Unregister Agent A',controller,subregistry,encode(ens,'unregister',[childId]));
  await add('Register Agent B',controller,subregistry,encode(ens,'register',['receivables',agentB.address,v.zeroAddress,v.zeroAddress,0n,expiry]));
  const [newDelegate]= (await simulate(steps,[view(gate,gateAbi,'currentDelegate')])).slice(-1);
  assert.equal(decode(gateAbi,'currentDelegate',newDelegate),agentB.address);
  const meta=async (base,target,inner,operation,callData,nonce)=>{
    const q=view(governed,blox,metaFunction,[lender.address,target,0n,inner,hash(operation),callData.slice(0,10),'0x'+callData.slice(10),
      {chainId:11155111n,nonce:0n,handlerContract:governed,handlerSelector:sig(handler),action:3,deadline,maxGasPrice:gasFee,signer:lender.address}]);
    const m=decode(blox,metaFunction,(await simulate(base,[q])).at(-1));
    assert.equal(m.params.nonce,nonce);
    return encode(blox,handler,[{...m,signature:await lender.sign({hash:m.message})}]);
  };
  const stateViews=[view(weth,token,'balanceOf',[governed]),view(usdc,token,'balanceOf',[controller]),
    view(gate,gateAbi,'financed',[tag]),view(gate,gateAbi,'usedQuote',[quoteNonce])];
  const checkState=(r,wethExpected,usdcExpected,consumed)=>{
    const [w,u,f,q]=r.slice(-4);
    assert.equal(decode(token,'balanceOf',w),wethExpected);
    assert.equal(decode(token,'balanceOf',u),usdcExpected);
    assert.equal(decode(gateAbi,'financed',f),consumed);
    assert.equal(decode(gateAbi,'usedQuote',q),consumed);
  };
  const record=id=>view(governed,blox,'getTransaction',[BigInt(id)]);
  const deniedHash=v.keccak256(v.encodeErrorResult({abi:error,errorName:'Denied'}));
  stage='rehearse stale and replacement acceptance';
  for(const [i,agent] of [agentA,agentB].entries()){
    const id=4+i;
    const data=await meta(steps,gate,12_000_000n,'INVOICE_CLOSE',encode(gateAbi,'close',await closeArgs(agent)),BigInt(i));
    await add(i?'Close with Agent B':'Reject Agent A’s stale acceptance',broadcaster,governed,data);
    Object.assign(steps.at(-1),{bloxId:id,bloxStatus:i?5:6,...i?{}:{resultHash:deniedHash}});
    const res=await simulate(steps,[record(id),...stateViews]);
    const observed=decode(blox,'getTransaction',res.at(-5));
    assert.equal(observed.status,steps.at(-1).bloxStatus);
    if(!i)assert.equal(observed.resultHash,deniedHash);
    checkState(res,i?0n:amountIn,i?usdcBefore+advance:usdcBefore,Boolean(i));
  }
  stage='rehearse on-chain policy denial and replay';
  const policyError=v.encodeErrorResult({abi:error,errorName:'SignerNotAuthorized',args:[lender.address]});
  const denial=await meta(steps,weth,3_000_000n,'INVOICE_APPROVAL',encode(token,'approve',[lender.address,amountIn]),2n);
  push('Reject unauthorized lender allowance',broadcaster,governed,denial);
  steps.at(-1).revert=policyError;
  const denialResult=(await simulate(steps)).at(-1);
  const revertData=denialResult.error?.data??denialResult.returnData;
  assert.ok(typeof revertData==='string'&&revertData.toLowerCase()===policyError.toLowerCase(),
    `policy denial selector ${String(revertData).slice(0,10)}, expected ${policyError.slice(0,10)}`);
  steps.at(-1).gasUsed=BigInt(denialResult.gasUsed);
  steps.at(-1).gas=steps.at(-1).gasUsed*145n/100n;
  stage='rehearse replay';
  const replay=await meta(steps,gate,12_000_000n,'INVOICE_CLOSE',encode(gateAbi,'close',await closeArgs(agentB)),2n);
  const replayStep={...steps[5],data:replay,nonce:outerNonces[broadcaster],gas:steps[5].gas};
  const replayed=await simulate([...steps,replayStep],[record(6),...stateViews]);
  assert.equal(decode(blox,'getTransaction',replayed.at(-5)).status,6);
  assert.equal(decode(blox,'getTransaction',replayed.at(-5)).resultHash,deniedHash);
  checkState(replayed,0n,usdcBefore+advance,true);
  const final=await simulate(steps,[view(weth,token,'allowance',[governed,lender.address]),...stateViews]);
  assert.equal(decode(token,'allowance',final.at(-5)),0n);
  checkState(final,0n,usdcBefore+advance,true);
  stage='write private exact bundle';
  const budgets={};
  for(const address of [controller,broadcaster]){
    budgets[address]=steps.filter(x=>x.from===address).reduce((n,s)=>n+s.value+s.gas*gasFee,0n);
    assert.ok(await c.getBalance({address,blockNumber})>=budgets[address]);
  }
  const plan={chainId:11155111,blockNumber,blockHash:block.hash,checkedAt:new Date().toISOString(),gate,config,broadcaster,lender:lender.address,agentA:agentA.address,agentB:agentB.address,
    expiry,deadline,quoteDigest:digest,quoteNonce,tag,advance,amountIn,estimatedSwapOutput:quote.result[0],usdcBefore,lenderUsdcBefore,budgets,replayData:replay,steps};
  const body=json(plan);
  fs.writeFileSync(out,body,{mode:0o600,flag:'wx'});
  const {replayData,...publicPlan}=plan;
  console.log(json({...publicPlan,digest:createHash('sha256').update(body).digest('hex'),steps:steps.map(({data,...s})=>({...s,dataHash:v.keccak256(data)}))}));
}

main().catch(e=>{console.error(`${stage}: ${e.name}: ${e.shortMessage||String(e.message).split('\n')[0].slice(0,180)}`);process.exitCode=1;})
  .finally(async()=>{await globalThis.curve_bn128?.terminate();});
