const v=require('viem');
const blox=require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const {quoteData}=require('./signing.cjs');
const {executionOutcome}=require('./agent.cjs');
const USDC='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238';
const gate=v.parseAbi([
  'struct Terms { uint256 amountIn; uint64 advance; address recipient; uint64 deadline; uint256 nonce; }',
  'struct Signature { uint8 v; bytes32 r; bytes32 s; }',
  'struct Proof { uint256[2] a; uint256[2][2] b; uint256[2] c; uint256[9] signals; }',
  'function close(Terms t, Signature lender, Signature agent, Proof p)',
  'function financed(uint256) view returns(bool)','function usedQuote(uint256) view returns(bool)',
  'event Financed(uint256 indexed tag,bytes32 indexed quote,address indexed recipient,uint256 advance)'
]);
const transfer=v.parseAbi(['event Transfer(address indexed from,address indexed to,uint256 value)']);
const same=(a,b)=>!!a&&!!b&&v.isAddressEqual(a,b);

// The expected original transaction and deal must come from the trusted journal.
async function readCloseResult(client,expected){
  const {hash,governed,settlement,requester,broadcaster,recipient,quote,tag,advance,quoteNonce}=expected;
  if(!v.isHash(hash)||await client.getChainId()!==11155111)throw Error('Expected a Sepolia transaction hash');
  const unverified={hash,state:'unverified'};
  try{
    const [tx,receipt]=await Promise.all([client.getTransaction({hash}),client.getTransactionReceipt({hash})]);
    const at=receipt.blockNumber;
    if(tx.hash!==hash||receipt.transactionHash!==hash||tx.blockHash!==receipt.blockHash||
      !same(tx.to,governed)||!same(tx.from,broadcaster)||tx.value!==0n||
      !same(receipt.to,governed)||!same(receipt.from,broadcaster))return unverified;
    const [head,canonical]=await Promise.all([client.getBlockNumber(),client.getBlock({blockNumber:at})]);
    if(head<at+1n||canonical.hash!==receipt.blockHash)return unverified;
    const {functionName,args:[meta]}=v.decodeFunctionData({abi:blox,data:tx.input});
    if(functionName!=='requestAndApproveExecution')return unverified;
    const {target,executionSelector,executionParams}=meta.txRecord.params;
    if(!same(target,settlement))return unverified;
    const call=v.decodeFunctionData({abi:gate,data:executionSelector+executionParams.slice(2)});
    if(call.functionName!=='close')return unverified;
    const [terms,,,proof]=call.args;
    if(!same(terms.recipient,recipient)||terms.advance!==advance||terms.nonce!==quoteNonce||
      proof.signals[0]!==tag||v.hashTypedData(quoteData({chainId:11155111,settlement,terms},0n))!==quote){
      return unverified;
    }
    if(receipt.status==='reverted')return executionOutcome({hash,receipt:'reverted'});
    const {readInnerOutcomes,GUARD_CONTROLLER_FUNCTION_SELECTORS}=await import('@bloxchain/sdk');
    const outcomes=readInnerOutcomes(receipt,{address:governed});
    if(outcomes.length!==1)return unverified;
    const [inner]=outcomes;
    if(tx.input.slice(0,10)!==GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR||
      inner.functionHash!==executionSelector||
      !same(inner.target,settlement)||!same(inner.requester,requester))return unverified;
    const details={internalId:inner.txId,bloxStatus:inner.status,blockNumber:at};
    if(inner.status===6)return {...executionOutcome({hash,receipt:receipt.status,bloxStatus:6,recordMatches:true}),...details};
    if(inner.status!==5)return unverified;
    const events=v.parseEventLogs({abi:gate,eventName:'Financed',logs:receipt.logs.filter(x=>same(x.address,settlement))});
    const paid=v.parseEventLogs({abi:transfer,eventName:'Transfer',logs:receipt.logs.filter(x=>same(x.address,USDC))})
      .filter(({args})=>same(args.from,settlement)&&same(args.to,recipient));
    if(events.length!==1||paid.length!==1||paid[0].args.value!==advance)return unverified;
    const {args}=events[0];
    if(args.tag!==tag||args.quote!==quote||!same(args.recipient,recipient)||args.advance!==advance)return unverified;
    const reads=await Promise.all([['financed',tag],['usedQuote',quoteNonce]].map(([functionName,arg])=>
      client.readContract({address:settlement,abi:gate,functionName,args:[arg],blockNumber:at})));
    if(!reads.every(result=>result===true))return unverified;
    return {...executionOutcome({hash,receipt:receipt.status,bloxStatus:5,recordMatches:true,payoutVerified:true}),
      ...details,payout:advance};
  }catch{return unverified;}
}

module.exports={readCloseResult,gate};
