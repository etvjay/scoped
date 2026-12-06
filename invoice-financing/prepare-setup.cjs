const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const v = require('viem');
const {generatePrivateKey, privateKeyToAccount} = require('viem/accounts');
const abi = require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const artifact = require('../out/InvoiceClose.sol/InvoiceClose.json');
const {fixture} = require('./proof.cjs');
const accounts = require('../bloxchain-mint-config.json');

const chainId = 11155111;
const governed = '0x897fd9DE50d26810109B993024a6443Cf5D4A86C';
const weth = '0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14';
const usdc = '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const maxInput = v.parseEther('0.0001');
const label = 'private-invoice-finance-demo';
const policy = v.keccak256(v.toHex('INVOICE_AGENT'));
const broadcasterRole = v.keccak256(v.toHex('BROADCASTER_ROLE'));
const ownerRole = v.keccak256(v.toHex('OWNER_ROLE'));
const op = s => v.keccak256(v.toHex(s));
const selector = v.toFunctionSelector;
const params = (shape, ...args) => v.encodeAbiParameters(v.parseAbiParameters(shape), args);
const closeSig =
  'close((uint256,uint64,address,uint64,uint256),(uint8,bytes32,bytes32),(uint8,bytes32,bytes32),(uint256[2],uint256[2][2],uint256[2],uint256[9]))';
const approveSig = 'approve(address,uint256)';
const handler = 'requestAndApproveExecution';
const method = name => selector(abi.find(x => x.type === 'function' && x.name === name));
const normalize = v.getAddress;
const json = x => JSON.stringify(x, (_, y) => typeof y === 'bigint' ? String(y) : y, 2) + '\n';
const digest = s => createHash('sha256').update(s).digest('hex');
const client = url => v.createPublicClient({cacheTime:0, pollingInterval:250, transport:v.http(url,{retryCount:0,timeout:12000})});
let stage = 'live preflight';

async function main() {
  const [file] = process.argv.slice(2);
  assert.ok(file?.startsWith('/root/.invoice-') && !fs.existsSync(file));
  const rpc = 'https://ethereum-sepolia-rpc.publicnode.com';
  const live = client(rpc);
  const owner = privateKeyToAccount(process.env.SEPOLIA_PRIVATE_KEY);
  const broadcaster = privateKeyToAccount(process.env.BLOXCHAIN_BROADCASTER_KEY);
  const agentKey = generatePrivateKey();
  const agent = privateKeyToAccount(agentKey);
  assert.equal(owner.address,accounts.from);
  assert.equal(broadcaster.address,accounts.broadcaster);
  assert.equal(await live.getChainId(),chainId);
  const block = await live.getBlock(), blockNumber = block.number;
  const read = (c,functionName,args=[],at,account=owner.address) =>
    c.readContract({address:governed,abi,functionName,args,account,blockNumber:at});
  const nonce = {};
  for (const address of [owner.address,broadcaster.address]) {
    nonce[address] = await live.getTransactionCount({address,blockNumber});
    assert.equal(await live.getTransactionCount({address,blockTag:'pending'}),nonce[address]);
  }
  assert.equal(await read(live,'owner',[],blockNumber),owner.address);
  assert.deepEqual(await read(live,'getBroadcasters',[],blockNumber),[broadcaster.address]);
  assert.ok(!(await read(live,'getSupportedRoles',[],blockNumber)).includes(policy));
  const signerNonce = await read(live,'getSignerNonce',[owner.address],blockNumber);
  const gate = v.getContractAddress({from:owner.address,nonce:BigInt(nonce[owner.address])});
  const issuer = await fixture({invoiceId:0n,face:0n,business:0n,asset:0n,advance:0n,quote:0n,secret:Buffer.alloc(32,12)});
  const cfg = {
    registry:'0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4',
    subregistry:'0x785cE4B25caEFd4330a3858eda307C95EaA22aE1',
    controller:owner.address,payout:owner.address,governed,lenderSigner:owner.address,
    verifier:'0x668548386f06431C4cc4268e5Da0f66984807971',
    router:'0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E',
    weth,usdc,fee:500,issuerX:issuer.issuerX,issuerY:issuer.issuerY,maxInput
  };
  const port = 18546;
  const anvil = spawn('./node_modules/.bin/anvil',
    ['--fork-url',rpc,'--fork-block-number',String(blockNumber),'--chain-id',String(chainId),
      '--base-fee',String(block.baseFeePerGas),'--accounts','0','--host','127.0.0.1','--port',String(port)],
    {stdio:['ignore','pipe','pipe']});
  try {
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Fork startup timed out')),15000);
      let log='';
      const update=buf=>{
        log=(log+buf).slice(-5000);
        if(log.includes(`Listening on 127.0.0.1:${port}`)){clearTimeout(timer);resolve();}
      };
      anvil.stdout.on('data',update); anvil.stderr.on('data',update);
      anvil.once('exit',code=>{clearTimeout(timer);reject(new Error(`Fork exited ${code}`));});
      anvil.once('error',err=>{clearTimeout(timer);reject(err);});
    });
    const fork=client(`http://127.0.0.1:${port}`);
    assert.equal(await fork.getChainId(),chainId);
    assert.equal((await fork.getBlock()).hash,block.hash);
    for (const address of Object.keys(nonce))
      await fork.request({method:'anvil_impersonateAccount',params:[address]});
    const maxFeePerGas=10_000_000n, maxPriorityFeePerGas=100_000n;
    const deadline=block.timestamp+86400n;
    const steps=[];
    const run=async(name,from,to,data,value=0n)=>{
      stage=name;
      const est=await fork.estimateGas({account:from,to,data,value});
      const gas=est*13n/10n;
      const n=nonce[from]++;
      const tx={from,...(to?{to}:{}),data,value:v.toHex(value),gas:v.toHex(gas),nonce:v.toHex(n),
        maxFeePerGas:v.toHex(maxFeePerGas),maxPriorityFeePerGas:v.toHex(maxPriorityFeePerGas)};
      const hash=await fork.request({method:'eth_sendTransaction',params:[tx]});
      const r=await fork.waitForTransactionReceipt({hash,timeout:10000,checkReplacement:false});
      assert.equal(r.status,'success',name);
      steps.push({name,from,to:to??null,data,value:String(value),gas:String(gas),nonce:n,
        maxFeePerGas:String(maxFeePerGas),maxPriorityFeePerGas:String(maxPriorityFeePerGas),
        forkGasUsed:String(r.gasUsed)});
      return r;
    };
    const init=v.encodeDeployData({abi:artifact.abi,bytecode:artifact.bytecode.object,args:[cfg,label]});
    const deployed=await run('Deploy InvoiceClose',owner.address,null,init);
    assert.equal(normalize(deployed.contractAddress),normalize(gate));
    const runtimeHash=v.keccak256(await fork.getCode({address:gate}));
    const currentDelegate=await fork.readContract({address:gate,abi:artifact.abi,functionName:'currentDelegate'});
    assert.equal(currentDelegate,'0x7C974d428B2D9542c74FF01dcb7750592eaD35E3');
    const funding=v.parseEther('0.0001');
    await run('Fund broadcaster for gas',owner.address,broadcaster.address,'0x',funding);

    const close=selector(closeSig), approve=selector(approveSig), relay=method(handler);
    assert.equal(close,selector(artifact.abi.find(x=>x.name==='close')));
    const register=(sig,operation)=>[2,params('string,string,uint8[]',sig,operation,[3,6])];
    const target=(sig,address)=>[0,params('bytes4,address',sig,address)];
    const permission=(role,sel,bits,forSel)=>[4,params('bytes32,(bytes4,uint16,bytes4[])',role,[sel,bits,[forSel]])];
    const encodeBatch=actions=>params('(uint8,bytes)[]',actions);
    const meta=async(signer,name,target,operation,executionSelector,executionParams)=>{
      const m=await read(fork,'generateUnsignedMetaTransactionForNew',
        [signer.address,target,0n,3_000_000n,op(operation),executionSelector,executionParams,
          {chainId:BigInt(chainId),nonce:0n,handlerContract:governed,handlerSelector:method(name),
            action:3,deadline,maxGasPrice:1_000_000_000n,signer:signer.address}]);
      return {...m,signature:await signer.sign({hash:m.message})};
    };
    const govern=async(title,name,executionTarget,operation,execSelector,execParams)=>{
      stage=title;
      const args=[await meta(owner,name,executionTarget,operation,execSelector,execParams)];
      const {result:id}=await fork.simulateContract({account:broadcaster.address,address:governed,abi,functionName:name,args});
      await run(title,broadcaster.address,governed,v.encodeFunctionData({abi,functionName:name,args}));
      const record=await read(fork,'getTransaction',[id]);
      assert.equal(record.status,5,`${title}: internal status ${record.status}`);
      Object.assign(steps.at(-1),{bloxId:String(id),bloxOperation:op(operation)});
    };
    await govern('Configure guard','guardConfigBatchRequestAndApprove',governed,'GUARD_CONFIG_BATCH',
      selector('executeGuardConfigBatch((uint8,bytes)[])'),
      encodeBatch([register(closeSig,'INVOICE_CLOSE'),target(close,gate),register(approveSig,'INVOICE_APPROVAL'),target(approve,weth)]));
    await govern('Configure roles','roleConfigBatchRequestAndApprove',governed,'ROLE_CONFIG_BATCH',
      selector('executeRoleConfigBatch((uint8,bytes)[])'),
      encodeBatch([[0,params('string,uint256','INVOICE_AGENT',1n)],[2,params('bytes32,address',policy,agent.address)],
        permission(policy,close,1<<3,close),permission(policy,relay,1<<3,close),
        permission(broadcasterRole,close,1<<6,close),permission(broadcasterRole,approve,1<<6,approve),
        permission(ownerRole,approve,1<<3,approve)]));
    await govern('Approve bounded WETH allowance',handler,weth,'INVOICE_APPROVAL',approve,params('address,uint256',gate,maxInput));
    stage='verify policy, allowance and exact signer denial';
    const allowanceAbi=v.parseAbi(['function allowance(address,address) view returns(uint256)']);
    assert.equal(await fork.readContract({address:weth,abi:allowanceAbi,functionName:'allowance',args:[governed,gate]}),maxInput);
    assert.deepEqual((await read(fork,'getFunctionWhitelistTargets',[close])).map(normalize),[normalize(gate)]);
    assert.deepEqual(await read(fork,'getFunctionWhitelistTargets',[approve]),[weth]);
    assert.deepEqual(await read(fork,'getWalletRoles',[agent.address]),[policy]);
    const agentPermissions=(await read(fork,'getActiveRolePermissions',[policy]))
      .map(p=>[p.functionSelector,p.grantedActionsBitmap,p.handlerForSelectors]);
    assert.deepEqual(agentPermissions.sort(),[[close,1<<3,[close]],[relay,1<<3,[close]]].sort());
    const denied=await meta(agent,handler,weth,'INVOICE_APPROVAL',approve,params('address,uint256',agent.address,maxInput));
    const denyData=v.encodeErrorResult({abi:v.parseAbi(['error SignerNotAuthorized(address)']),errorName:'SignerNotAuthorized',args:[agent.address]});
    stage='verify exact signer denial';
    await assert.rejects(fork.request({method:'eth_call',params:[{from:broadcaster.address,to:governed,
      data:v.encodeFunctionData({abi,functionName:handler,args:[denied]})},'latest']}),
      e=>{
        for (let cause=e;cause;cause=cause.cause)
          if (typeof cause.data==='string' && cause.data.toLowerCase()===denyData.toLowerCase()) return true;
        console.error('Observed denial selector:',typeof e.data==='string'?e.data.slice(0,10):'missing', 'Expected:',denyData.slice(0,10));
        return false;
      });

    const maxGas=steps.reduce((total,s)=>total+BigInt(s.gas)*maxFeePerGas,0n);
    const relayGas=steps.filter(s=>s.from===broadcaster.address).reduce((total,s)=>total+BigInt(s.gas)*maxFeePerGas,0n);
    stage=`check budgets (relay max ${v.formatEther(relayGas)} ETH)`;
    assert.ok(funding>=relayGas);
    assert.ok(await live.getBalance({address:owner.address,blockNumber})>=funding+maxGas-relayGas);
    stage='save bundle';
    const bundle={chainId,blockNumber,blockHash:block.hash,checkedAt:new Date().toISOString(),deadline,signerNonce,
      gate,runtimeHash,currentDelegate,config:cfg,label,broadcaster:broadcaster.address,agent:agent.address,
      policy,close,approve,relay,maxGas,funding,denial:'SignerNotAuthorized(address)',steps};
    const body=json(bundle);
    fs.writeFileSync(file,body,{flag:'wx',mode:0o600});
    fs.writeFileSync(`${file}.agent.env`,`INVOICE_LENDER_AGENT_KEY=${agentKey}\n`,{flag:'wx',mode:0o600});
    console.log(json({...bundle,digest:digest(body),steps:steps.map(({data,...step})=>({...step,dataHash:v.keccak256(data)}))}));
  } finally {
    anvil.kill();
  }
}
main().catch(e=>{console.error(`${stage}: ${e.name}`);process.exitCode=1;});
