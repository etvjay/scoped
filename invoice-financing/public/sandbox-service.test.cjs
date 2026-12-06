const test=require('node:test');
const assert=require('node:assert/strict');
const {privateKeyToAccount,generatePrivateKey}=require('viem/accounts');
const {createSandboxService}=require('./sandbox-service.cjs');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const address=n=>'0x'+String(n).padStart(40,'0');

test('funding is derived from the saved sandbox deal and cannot sign without exact approval',async()=>{
  const signer=privateKeyToAccount(generatePrivateKey());
  const exporter=address(1),governed=address(2),settlement=address(3),treasury=signer.address;
  const config={governed,settlement};
  const deal={id:'deal',chainId:11155111,pairingId:'pair',config,
    terms:{recipient:exporter,amountIn:MAX_INPUT,advance:1000000n,deadline:500n}};
  let row,approved=false,signed=0,mode='byo',changeNonce=false;
  const service=createSandboxService({
    client:{getBlock:async()=>({number:40n,timestamp:100n}),readContract:async()=>MAX_INPUT},
    deals:{get:()=>deal},lookupPairing:async()=>({mode,pairingId:'pair',exporter,governed,settlement,config}),
    budget:{treasury,get:()=>row,reserve:input=>row={...input,state:'reserved'}},
    ready:async()=>true,worker:{submit:async(id,raw)=>({id,raw})},
    review:async step=>({...step,nonce:4,gas:100n,maxFeePerGas:1n,maxPriorityFeePerGas:0n,maxCost:100n}),
    sign:async({to,data,chainId,nonce,gas,maxFeePerGas,maxPriorityFeePerGas})=>{
      signed++;
      return signer.signTransaction({type:'eip1559',to,data,chainId,nonce:nonce+Number(changeNonce),
        gas,maxFeePerGas,maxPriorityFeePerGas});
    },authorize:async()=>approved
  });
  await assert.rejects(service.fund('deal'),/sandbox pairing/);
  mode='sandbox';
  const preview=await service.preview('deal');
  assert.equal(preview.step.to,WETH);
  assert.equal(preview.step.from,treasury);
  assert.equal(preview.step.value,0n);
  assert.equal(row.amount,MAX_INPUT);
  await assert.rejects(service.fund('deal'),/approval/);
  assert.equal(signed,0);
  approved=true;
  assert.equal((await service.fund('deal')).id,'deal');
  assert.equal(signed,1);
  changeNonce=true;
  await assert.rejects(service.fund('deal'),/reviewed envelope/);
});
