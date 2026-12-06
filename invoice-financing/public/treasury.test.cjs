const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const v=require('viem');
const {privateKeyToAccount}=require('viem/accounts');
const {openBudget,WETH,MAX_INPUT}=require('./funding.cjs');
const {sandboxTreasury}=require('./treasury.cjs');

const address=n=>v.getAddress(v.toHex(n,{size:20}));
const treasury=privateKeyToAccount(v.keccak256(v.toHex('local sandbox test signer')));
const wrongSigner=privateKeyToAccount(v.keccak256(v.toHex('local unrelated test signer')));
const pair={pairingId:'pair-1',exporter:address(1),governed:address(11),mode:'sandbox'};
const abi=v.parseAbi(['function transfer(address,uint256) returns(bool)',
  'event Transfer(address indexed from,address indexed to,uint256 value)']);
const sign=(fields={},signer=treasury)=>signer.signTransaction({
  type:'eip1559',chainId:11155111,to:WETH,nonce:7,gas:70000n,maxFeePerGas:2000000000n,maxPriorityFeePerGas:100000000n,
  data:v.encodeFunctionData({abi,functionName:'transfer',args:[pair.governed,MAX_INPUT]}),...fields
});
function fixture(t,{lookupPairing=async()=>pair,verifyRecoveryReady=async()=>true}={}){
  const dir=mkdtempSync(join(tmpdir(),'invoice-treasury-'));
  const config={file:join(dir,'budget.db'),cap:MAX_INPUT,treasury:treasury.address,cooldownSeconds:120};
  let budget=openBudget(config),calls=0,stateAtSend;
  const receipts=new Map();
  const blockHash=v.toHex(91,{size:32});
  t.after(()=>{budget.close();rmSync(dir,{recursive:true});});
  let reclaimTx;
  const recovery=address(27),keeper=address(28);
  const client={
    getChainId:async()=>11155111,
    getBlockNumber:async()=>127n,
    getBlock:async()=>({timestamp:300n,hash:blockHash}),
    getTransaction:async()=>reclaimTx,
    async sendRawTransaction(){
      calls++;
      stateAtSend=budget.get('req');
      throw Error('RPC timed out after submission');
    },
    async getTransactionReceipt({hash}){
      if(!receipts.has(hash))throw Error('Receipt unavailable');
      return receipts.get(hash);
    }
  };
  const adapter=()=>sandboxTreasury({budget,client,
    lookupPairing,verifyRecoveryReady,maxNetworkFee:140000000000000n,now:()=>102,
    lookupRecovery:async()=>({recovery,keeper,quoteNonce:17n,expiresAt:200n})});
  budget.reserve({...pair,requestId:'req',amount:MAX_INPUT,expiresAt:200},100);
  return {budget,adapter,calls:()=>calls,stateAtSend:()=>stateAtSend,restart(){budget.close();budget=openBudget(config);},
    mine(hash,amount=MAX_INPUT){
      receipts.set(hash,{status:'success',transactionHash:hash,blockNumber:124n,blockHash,logs:[{address:WETH,
        topics:v.encodeEventTopics({abi,eventName:'Transfer',args:{from:treasury.address,to:pair.governed}}),
        data:v.encodeAbiParameters([{type:'uint256'}],[amount])}]});
    },
    mineReclaim(hash,to=recovery){
      reclaimTx={hash,to,from:keeper,value:0n,input:'0x'+v.toFunctionSelector('reclaim()').slice(2)};
      const recoveryAbi=v.parseAbi(['event Reclaimed(uint256 indexed quoteNonce,address indexed governed,address indexed treasury,uint256 amount)']);
      receipts.set(hash,{status:'success',transactionHash:hash,blockNumber:126n,blockHash,logs:[{address:WETH,
        topics:v.encodeEventTopics({abi,eventName:'Transfer',args:{from:pair.governed,to:treasury.address}}),
        data:v.encodeAbiParameters([{type:'uint256'}],[MAX_INPUT])},
        {address:recovery,topics:v.encodeEventTopics({abi:recoveryAbi,eventName:'Reclaimed',
          args:{quoteNonce:17n,governed:pair.governed,treasury:treasury.address}}),
        data:v.encodeAbiParameters([{type:'uint256'}],[MAX_INPUT])}]});
    }};
}

test('sandbox locks no funding intent unless recovery readiness is verified for the exact reservation',async t=>{
  const f=fixture(t,{verifyRecoveryReady:async({row,pair:verified})=>{
    assert.equal(row.requestId,'req');
    assert.equal(row.amount,MAX_INPUT);
    assert.equal(row.expiresAt,200);
    assert.equal(verified.governed,pair.governed);
    return false;
  }});
  await assert.rejects(f.adapter().submit('req',await sign()),/recovery/i);
  assert.equal(f.budget.get('req').state,'reserved');
  assert.equal(f.calls(),0);
});

test('ambiguous sandbox funding survives restart and reconciles only the originally signed hash',async t=>{
  const f=fixture(t),tx=await sign(),hash=v.keccak256(tx);
  const first=await f.adapter().submit('req',tx);
  assert.equal(first.state,'funding_unknown');
  assert.equal(first.pendingFundingHash,hash);
  assert.equal(f.stateAtSend().pendingFundingHash,hash);
  assert.equal(f.stateAtSend().fundingNonce,7);
  assert.equal(f.calls(),1);
  f.restart();
  assert.equal((await f.adapter().submit('req',tx)).pendingFundingHash,hash);
  assert.equal((await f.adapter().reconcile('req')).state,'funding_unknown');
  assert.equal(f.calls(),1);
  const other=v.keccak256(await sign({nonce:8}));
  f.mine(other);
  assert.equal((await f.adapter().reconcile('req',other)).state,'funding_unknown');
  f.mine(hash,MAX_INPUT-1n);
  assert.equal((await f.adapter().reconcile('req')).state,'funding_unknown');
  f.mine(hash);
  const funded=await f.adapter().reconcile('req');
  assert.equal(funded.state,'funded');
  assert.equal(funded.fundingHash,hash);
});

test('sandbox rejects writes outside the verified pairing and exact transaction limits',async t=>{
  const f=fixture(t);
  for(const tx of [
    await sign({},wrongSigner),await sign({chainId:1}),await sign({value:1n}),
    await sign({maxFeePerGas:2000000001n}),await sign({to:address(3)}),
    await sign({data:v.encodeFunctionData({abi,functionName:'transfer',args:[address(3),MAX_INPUT]})})
  ])await assert.rejects(f.adapter().submit('req',tx),/funding transaction/);
  const bad=fixture(t,{lookupPairing:async()=>({...pair,mode:'byo'})});
  await assert.rejects(bad.adapter().submit('req',await sign()),/pairing/);
  assert.equal(f.budget.get('req').state,'reserved');
  assert.equal(f.calls(),0);
  assert.equal(bad.calls(),0);
});

test('a reclaim returns capacity only on the pinned recovery contract and expiry',async t=>{
  const f=fixture(t),adapter=f.adapter(),signed=await sign(),initial=v.keccak256(signed);
  await adapter.submit('req',signed);
  f.mine(initial);
  assert.equal((await adapter.reconcile('req')).state,'funded');
  const reclaimed=v.toHex(73,{size:32});
  f.mineReclaim(reclaimed,address(29));
  await assert.rejects(adapter.reconcileReclaim('req',reclaimed),/recovery transaction/);
  assert.equal(f.budget.committed(),MAX_INPUT);
  f.mineReclaim(reclaimed);
  assert.equal((await adapter.reconcileReclaim('req',reclaimed)).state,'reclaimed');
  assert.equal(f.budget.committed(),0n);
});
