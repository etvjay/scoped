const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {verifiedFundingFor}=require('./funding-readiness.cjs');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const address=i=>v.getAddress(v.toHex(i,{size:20}));
const blockNumber=27n,governed=address(1),settlement=address(2),exporter=address(3);
const deal={id:'deal-1',chainId:11155111,config:{governed,settlement},
  terms:{amountIn:MAX_INPUT,advance:1000000n,recipient:exporter,deadline:200n}};
function client(allowance=MAX_INPUT){
  return {getChainId:async()=>11155111,readContract:async ({address,functionName,args,blockNumber:at})=>{
    assert.equal(address,WETH);assert.equal(at,blockNumber);
    assert.deepEqual(args,functionName==='allowance'?[governed,settlement]:[governed]);
    return functionName==='allowance'?allowance:MAX_INPUT;
  }};
}
test('BYO requires same-block exact allowance and balance with no sandbox dependency',async()=>{
  const params={deal,blockNumber};
  const pairing={mode:'byo',exporter,governed,settlement};
  assert.equal(await verifiedFundingFor({client:client(),lookupPairing:async()=>pairing})(params),true);
  assert.equal(await verifiedFundingFor({client:client(MAX_INPUT+1n),lookupPairing:async()=>pairing})(params),false);
});
test('sandbox also requires its exact funded reservation and advance cap',async()=>{
  const pairing={mode:'sandbox',pairingId:'pair-1',exporter,governed,settlement,reservationId:'request-1'};
  const reservation={pairingId:'pair-1',amount:MAX_INPUT,state:'funded',governed,exporter,expiresAt:200};
  const check=row=>verifiedFundingFor({client:client(),lookupPairing:async()=>pairing,budget:{get:id=>id==='request-1'?row:null}});
  assert.equal(await check(reservation)({deal,blockNumber}),true);
  assert.equal(await check({...reservation,state:'funding_unknown'})({deal,blockNumber}),false);
  assert.equal(await check({...reservation,expiresAt:201})({deal,blockNumber}),false);
  assert.equal(await check(reservation)({deal:{...deal,terms:{...deal.terms,advance:1000001n}},blockNumber}),false);
});
