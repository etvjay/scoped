const v=require('viem');
const abi=require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const {gate}=require('./execution.cjs');
const {prepareGovernedAuthorization}=require('./close-authorization.cjs');
const CLOSE='close((uint256,uint64,address,uint64,uint256),(uint8,bytes32,bytes32),(uint8,bytes32,bytes32),(uint256[2],uint256[2][2],uint256[2],uint256[9]))';
const APPROVE='approve(address,uint256)';
const CLOSE_SELECTOR=v.toFunctionSelector(gate.find(x=>x.name==='close'));
const APPROVE_SELECTOR=v.toFunctionSelector(APPROVE);
const hash=s=>v.keccak256(v.toHex(s));
const pack=(types,args)=>v.encodeAbiParameters(v.parseAbiParameters(types),args);
const handler=name=>v.toFunctionSelector(abi.find(x=>x.type==='function'&&x.name===name));
const RELAY='requestAndApproveExecution';
const AGENT_ROLE=hash('INVOICE_AGENT');
const OWNER_ROLE=hash('OWNER_ROLE');
const BROADCASTER_ROLE=hash('BROADCASTER_ROLE');
const sign=1<<3, execute=1<<6;

// An owner signs all three operations. The close agent is never granted
// allowance management, guard changes, role management, or withdrawals.
function planLenderPolicy({chainId,lenderOwner,lenderAgent,broadcaster,governed,settlement,amount}){
  if(chainId!==11155111)throw Error('Expected Sepolia');
  if(typeof amount!=='bigint'||amount<=0n||amount>MAX_INPUT)throw Error('Invalid bounded allowance');
  const [owner,agent,relay,account,target]=[lenderOwner,lenderAgent,broadcaster,governed,settlement]
    .map(address=>v.getAddress(address));
  if(new Set([owner,agent,relay,account,target]).size!==5||[owner,agent,relay,account,target].includes(v.zeroAddress)){
    throw Error('Expected isolated lender participants and settlement');
  }
  const op=(stage,functionName,executionTarget,operation,executionSelector,executionParams)=>({
    stage,chainId,signer:owner,broadcaster:relay,governed:account,target:executionTarget,
    functionName,handlerSelector:handler(functionName),operationType:hash(operation),executionSelector,executionParams
  });
  const register=(signature,operation)=>[2,pack('string,string,uint8[]',[signature,operation,[3,6]])];
  const allow=(selector,to)=>[0,pack('bytes4,address',[selector,to])];
  const permission=(role,selector,bitmap,executionSelector)=>
    [4,pack('bytes32,(bytes4,uint16,bytes4[])',[role,[selector,bitmap,[executionSelector]]])];
  const batch=actions=>pack('(uint8,bytes)[]',[actions]);
  return [
    op('configure_guard','guardConfigBatchRequestAndApprove',account,'GUARD_CONFIG_BATCH',
      v.toFunctionSelector('executeGuardConfigBatch((uint8,bytes)[])'),batch([
        register(CLOSE,'INVOICE_CLOSE'),allow(CLOSE_SELECTOR,target),
        register(APPROVE,'INVOICE_APPROVAL'),allow(APPROVE_SELECTOR,WETH)
      ])),
    op('configure_roles','roleConfigBatchRequestAndApprove',account,'ROLE_CONFIG_BATCH',
      v.toFunctionSelector('executeRoleConfigBatch((uint8,bytes)[])'),batch([
        [0,pack('string,uint256',['INVOICE_AGENT',1n])],[2,pack('bytes32,address',[AGENT_ROLE,agent])],
        permission(AGENT_ROLE,CLOSE_SELECTOR,sign,CLOSE_SELECTOR),permission(AGENT_ROLE,handler(RELAY),sign,CLOSE_SELECTOR),
        permission(BROADCASTER_ROLE,CLOSE_SELECTOR,execute,CLOSE_SELECTOR),
        permission(BROADCASTER_ROLE,APPROVE_SELECTOR,execute,APPROVE_SELECTOR),
        permission(OWNER_ROLE,APPROVE_SELECTOR,sign,APPROVE_SELECTOR)
      ])),
    op('approve_funding',RELAY,WETH,'INVOICE_APPROVAL',APPROVE_SELECTOR,pack('address,uint256',[target,amount]))
  ];
}

async function prepareLenderPolicyStep(client,{config,stage,blockNumber,innerGas,maxGasPrice,deadline}){
  if(await client.getChainId()!==11155111)throw Error('Expected Sepolia');
  const op=planLenderPolicy(config).find(x=>x.stage===stage);
  if(!op)throw Error('Unknown lender policy stage');
  return prepareGovernedAuthorization(client,{...op,blockNumber,innerGas,maxGasPrice,deadline,readerAccount:op.signer});
}

// Pass only a scope returned by readSandboxRecoveryIdentity. Only the
// owner authorizes this bounded approval; the close-only role is unchanged.
function planRecoveryApproval(config,scope){
  const recovery=v.getAddress(scope.recovery);
  if(!v.isAddressEqual(config.governed,scope.governed)||!v.isAddressEqual(config.settlement,scope.settlement)||
    [v.zeroAddress,config.governed,config.settlement,config.lenderOwner].some(x=>v.isAddressEqual(x,recovery))){
    throw Error('Unexpected sandbox recovery scope');
  }
  const [, ,approval]=planLenderPolicy({...config,amount:scope.amount});
  return {...approval,stage:'approve_sandbox_recovery',executionParams:pack('address,uint256',[recovery,scope.amount])};
}

// Pin all reads to the funding block. The custom role must have no other
// grants, even if the exact close itself would still simulate successfully.
async function readLenderPolicy(client,config,blockNumber){
  if(typeof blockNumber!=='bigint'||blockNumber<0n||await client.getChainId()!==11155111)return false;
  const {governed,lenderOwner,lenderAgent,settlement}=config;
  const read=(functionName,arg)=>client.readContract({address:governed,abi,functionName,
    args:[arg],account:lenderOwner,blockNumber});
  const only=(values,wanted)=>Array.isArray(values)&&values.length===1&&
    String(values[0]).toLowerCase()===wanted.toLowerCase();
  const matches=(p,selector,bitmap,target=selector)=>p?.functionSelector===selector&&
    p.grantedActionsBitmap===bitmap&&only(p.handlerForSelectors,target);
  const schema=(s,selector,operation)=>s?.functionSelector===selector&&s.operationType===hash(operation)&&
    s.supportedActionsBitmap===(sign|execute)&&s.enforceHandlerRelations&&only(s.handlerForSelectors,selector);
  try{
    const [roles,members,permissions,relayPermissions,closeTargets,approveTargets,closeSchema,approveSchema]=await Promise.all([
      read('getWalletRoles',lenderAgent),read('getAuthorizedWallets',AGENT_ROLE),
      read('getActiveRolePermissions',AGENT_ROLE),read('getActiveRolePermissions',BROADCASTER_ROLE),
      read('getFunctionWhitelistTargets',CLOSE_SELECTOR),read('getFunctionWhitelistTargets',APPROVE_SELECTOR),
      read('getFunctionSchema',CLOSE_SELECTOR),read('getFunctionSchema',APPROVE_SELECTOR)
    ]);
    return only(roles,AGENT_ROLE)&&only(members,lenderAgent)&&permissions.length===2&&
      permissions.some(p=>matches(p,CLOSE_SELECTOR,sign))&&permissions.some(p=>matches(p,handler(RELAY),sign,CLOSE_SELECTOR))&&
      relayPermissions.some(p=>matches(p,CLOSE_SELECTOR,execute))&&relayPermissions.some(p=>matches(p,APPROVE_SELECTOR,execute))&&
      only(closeTargets,settlement)&&only(approveTargets,WETH)&&
      schema(closeSchema,CLOSE_SELECTOR,'INVOICE_CLOSE')&&schema(approveSchema,APPROVE_SELECTOR,'INVOICE_APPROVAL');
  }catch{return false;}
}

module.exports={planLenderPolicy,prepareLenderPolicyStep,planRecoveryApproval,readLenderPolicy};
