const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const abi=require('@bloxchain/contracts/abi/BasicFactory.abi.json');
const {planGovernedMint,readGovernedPair}=require('./governed-provision.cjs');
const address=i=>v.getAddress(v.toHex(i,{size:20}));
const pair={chainId:11155111,exporter:address(1),lenderOwner:address(2),
  lenderAgent:address(3),broadcaster:address(4),recovery:address(5)};
test('official deterministic mint isolates exporters even with the same lender',async()=>{
  const a=await planGovernedMint(pair),again=await planGovernedMint(pair);
  const b=await planGovernedMint({...pair,exporter:address(6)});
  assert.deepEqual(a,again);
  assert.notEqual(a.expected.governed,b.expected.governed);
  assert.notEqual(a.expected.pairingId,b.expected.pairingId);
  assert.equal(a.to,'0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8');
  assert.equal(a.from,address(2));
  const {functionName,args}=v.decodeFunctionData({abi,data:a.data});
  assert.equal(functionName,'cloneBloxDeterministic');
  assert.deepEqual(args,[address(2),address(4),address(5),86400n,0n,a.expected.pairingId]);
  await assert.rejects(planGovernedMint({...pair,lenderAgent:pair.lenderOwner}),/distinct/);
  await assert.rejects(planGovernedMint({...pair,chainId:1}),/Sepolia/);
});

test('reuses only a canonical governed account with matching live owner, broadcaster, recovery and timelock',async()=>{
  const mint=await planGovernedMint(pair);
  const blockNumber=42n;
  const state={implementation:mint.expected.implementation,predictClone:mint.expected.governed,
    isClone:false,owner:pair.lenderOwner,getBroadcasters:[pair.broadcaster],
    getRecovery:pair.recovery,getTimeLockPeriodSec:86400n};
  let code;
  const client={getChainId:async()=>11155111,
    getCode:async req=>{assert.deepEqual(req,{address:mint.expected.governed,blockNumber});return code;},
    async readContract(req){
      assert.equal(req.blockNumber,blockNumber);
      if(req.functionName==='predictClone')assert.deepEqual(req.args,[pair.lenderOwner,pair.lenderOwner,0n,mint.expected.pairingId]);
      if(['owner','getBroadcasters','getRecovery','getTimeLockPeriodSec'].includes(req.functionName)){
        assert.equal(req.address,mint.expected.governed);assert.equal(req.account,pair.lenderOwner);
      }else assert.equal(req.address,mint.to);
      return state[req.functionName];
    }};
  assert.equal((await readGovernedPair(client,pair,blockNumber)).step.data,mint.data);
  code='0x6000';
  await assert.rejects(readGovernedPair(client,pair,blockNumber),/provenance/);
  state.isClone=true;
  const outcome=await readGovernedPair(client,pair,blockNumber);
  assert.equal(outcome.state,'minted');
  assert.equal(outcome.governed,mint.expected.governed);
  assert.equal(outcome.step,null);
  for(const [key,value] of Object.entries({owner:address(7),getBroadcasters:[pair.broadcaster,address(8)],
    getRecovery:address(9),getTimeLockPeriodSec:1n})){
    const prior=state[key];state[key]=value;
    await assert.rejects(readGovernedPair(client,pair,blockNumber),/roles/);
    state[key]=prior;
  }
});
