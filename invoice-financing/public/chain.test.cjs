const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('viem');
const {sepoliaReaders,UNIVERSAL_RESOLVER,POINTER_KEY,ENDPOINT_KEY,readWethTransfer}=require('./chain.cjs');
const {WETH,MAX_INPUT}=require('./funding.cjs');
const address=n=>v.getAddress(v.toHex(n,{size:20}));
const {resolveAgent}=require('./agent.cjs');
const blockNumber=12281608n;
const records=v.parseAbi(['function addr(bytes32,uint256) returns(bytes)','function text(bytes32,string) returns(string)']);

test('discovery reads canonical resolver and settlement at the same block and rejects CCIP fallback',async()=>{
  const mock={
    getChainId:async()=>11155111,
    readContract:async({address:to,functionName,args,blockNumber:at})=>{
      assert.equal(at,blockNumber);
      if(functionName==='currentDelegate'){assert.equal(to,address(1));return address(5);}
      assert.equal(to,UNIVERSAL_RESOLVER);
      const call=v.decodeFunctionData({abi:records,data:args[1]});
      if(call.functionName==='addr'){
        assert.equal(call.args[1],60n);
        return [v.encodeAbiParameters([{type:'bytes'}],[address(5)]),address(6)];
      }
      assert.ok([POINTER_KEY,ENDPOINT_KEY].includes(call.args[1]));
      return [v.encodeAbiParameters([{type:'string'}],[call.args[1]===POINTER_KEY?'agent.example.eth':'https://example.org/mcp']),address(6)];
    }
  };
  const readers=sepoliaReaders(mock,{exporterName:'exporter.example.eth',settlement:address(1)});
  assert.equal((await resolveAgent({chainId:11155111,exporterName:'exporter.example.eth',blockNumber},readers)).signer,address(5));
  await assert.rejects(resolveAgent({chainId:11155111,exporterName:'other.example.eth',blockNumber},readers),/namespace/);
  mock.readContract=async()=>{throw Error('OffchainLookup');};
  await assert.rejects(resolveAgent({chainId:11155111,exporterName:'exporter.example.eth',blockNumber},readers),/OffchainLookup/);
});

test('recognizes one matching canonical WETH transfer in a successful receipt',async()=>{
  const hash=v.toHex(11,{size:32}),from=address(9),to=address(12);
  const log={address:WETH,topics:v.encodeEventTopics({abi:v.parseAbi(['event Transfer(address indexed from,address indexed to,uint256 value)']),
    eventName:'Transfer',args:{from,to}}),data:v.encodeAbiParameters([{type:'uint256'}],[MAX_INPUT])};
  const blockHash=v.toHex(29,{size:32});
  const receipt={status:'success',transactionHash:hash,blockNumber,blockHash,logs:[log]};
  const client={getChainId:async()=>11155111,getTransactionReceipt:async()=>receipt,
    getBlockNumber:async()=>blockNumber+1n,getBlock:async()=>({hash:blockHash})};
  const expected={hash,from,to,amount:MAX_INPUT};
  assert.deepEqual(await readWethTransfer(client,expected),{...expected,blockNumber});
  for(const logs of [[{...log,address:address(20)}],[log,log],[{...log,data:v.toHex(0n,{size:32})}]]){
    await assert.rejects(readWethTransfer({...client,getTransactionReceipt:async()=>({...receipt,logs})},expected),/WETH transfer/);
  }
  await assert.rejects(readWethTransfer({...client,getBlockNumber:async()=>blockNumber},expected),/confirmations/);
  await assert.rejects(readWethTransfer({...client,getBlock:async()=>({hash:v.zeroHash})},expected),/canonical/);
});
