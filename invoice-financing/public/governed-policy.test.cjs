const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {planLenderPolicy,readLenderPolicy,planRecoveryApproval}=require('./governed-policy.cjs');
const {WETH}=require('./funding.cjs');
const address=i=>v.getAddress(v.toHex(i,{size:20}));
const config={chainId:11155111,lenderOwner:address(2),lenderAgent:address(3),
  broadcaster:address(4),governed:address(5),settlement:address(6),amount:100000000000000n};
const decode=(types,data)=>v.decodeAbiParameters(v.parseAbiParameters(types),data);

test('governed setup grants the delegate only the close action and one exact WETH allowance',()=>{
  const [guard,roles,approval]=planLenderPolicy(config);
  assert.deepEqual([guard.signer,roles.signer,approval.signer],[config.lenderOwner,config.lenderOwner,config.lenderOwner]);
  const [guards]=decode('(uint8,bytes)[]',guard.executionParams);
  assert.deepEqual(guards.filter(([action])=>action===0).map(([,p])=>decode('bytes4,address',p)),[
    ['0x187ec212',config.settlement],['0x095ea7b3',WETH]
  ]);
  const policy=v.keccak256(v.toHex('INVOICE_AGENT'));
  const [permissions]=decode('(uint8,bytes)[]',roles.executionParams);
  const agent=permissions.filter(([action])=>action===4).map(([,data])=>decode('bytes32,(bytes4,uint16,bytes4[])',data))
    .filter(([role])=>role===policy).map(([,permission])=>permission);
  assert.deepEqual(agent,[['0x187ec212',8,['0x187ec212']],['0xde0df793',8,['0x187ec212']]]);
  assert.equal(approval.target,WETH);
  assert.deepEqual(decode('address,uint256',approval.executionParams),[config.settlement,config.amount]);
  assert.throws(()=>planLenderPolicy({...config,amount:config.amount+1n}),/allowance/);
});

test('live readiness denies any extra agent permission or close target',async()=>{
  const close='0x187ec212',relay='0xde0df793',approve='0x095ea7b3';
  const agent=v.keccak256(v.toHex('INVOICE_AGENT'));
  const permission=(functionSelector,grantedActionsBitmap,selector=functionSelector)=>({
    functionSelector,grantedActionsBitmap,handlerForSelectors:[selector]
  });
  const permissions=[permission(close,8),permission(relay,8,close)];
  const targets=[config.settlement];
  const client={getChainId:async()=>11155111,readContract:async ({account,address,blockNumber,functionName,args:[selector]})=>{
    assert.equal(account,config.lenderOwner);assert.equal(address,config.governed);assert.equal(blockNumber,54n);
    switch(functionName){
      case 'getWalletRoles':return [agent];
      case 'getAuthorizedWallets':return [config.lenderAgent];
      case 'getActiveRolePermissions':return selector===agent?permissions:[permission(close,64),permission(approve,64)];
      case 'getFunctionWhitelistTargets':return selector===close?targets:[WETH];
      case 'getFunctionSchema':return {functionSelector:selector,
        operationType:v.keccak256(v.toHex(selector===close?'INVOICE_CLOSE':'INVOICE_APPROVAL')),
        supportedActionsBitmap:72,enforceHandlerRelations:true,handlerForSelectors:[selector]};
    }
    throw Error('Unexpected policy read');
  }};
  assert.equal(await readLenderPolicy(client,config,54n),true);
  permissions.push(permission(approve,8));
  assert.equal(await readLenderPolicy(client,config,54n),false);
  permissions.pop();
  targets.push(config.broadcaster);
  assert.equal(await readLenderPolicy(client,config,54n),false);
});

test('recovery allowance grants only the verified sandbox instance and exact amount',()=>{
  const scope={governed:config.governed,settlement:config.settlement,recovery:address(7),amount:720n};
  const op=planRecoveryApproval(config,scope);
  assert.equal(op.stage,'approve_sandbox_recovery');
  assert.equal(op.target,WETH);
  assert.equal(op.signer,config.lenderOwner);
  assert.deepEqual(decode('address,uint256',op.executionParams),[scope.recovery,720n]);
  assert.throws(()=>planRecoveryApproval(config,{...scope,governed:address(8)}),/recovery/);
  assert.throws(()=>planRecoveryApproval(config,{...scope,recovery:config.settlement}),/recovery/);
});
