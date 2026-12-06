const assert=require('node:assert/strict');
const v=require('viem');
const {createSepoliaReader,verifyOnSepolia}=require('./chain.cjs');
const {validateProof,agentContext}=require('./deal.cjs');
const {quoteData,acceptanceData,verifySignature}=require('./signing.cjs');
const gate=require('../../out/InvoiceClose.sol/InvoiceClose.json').abi;
const blox=require('@bloxchain/contracts/abi/BasicAccount.abi.json');
const txHash='0x315ed634740a63e11dd2f7ed39ce3eb54e600e90c5326fc7cc21d6a36a401c22';

async function main(){
  const c=createSepoliaReader(process.env.SEPOLIA_RPC_URL);
  assert.equal(await c.getChainId(),11155111);
  const [tx,receipt]=await Promise.all([c.getTransaction({hash:txHash}),c.getTransactionReceipt({hash:txHash})]);
  assert.equal(receipt.status,'success');
  assert.equal(receipt.blockNumber,12281470n);
  const blockNumber=receipt.blockNumber,block=await c.getBlock({blockNumber});
  const {functionName,args:[meta]}=v.decodeFunctionData({abi:blox,data:tx.input});
  assert.equal(functionName,'requestAndApproveExecution');
  const {target:settlement,executionSelector,executionParams}=meta.txRecord.params;
  assert.equal(settlement,'0x7668F5048DEdBd9f60922f3c542939D76CAF4539');
  const close=v.decodeFunctionData({abi:gate,data:executionSelector+executionParams.slice(2)});
  assert.equal(close.functionName,'close');
  const [terms,lenderSignature,agentSignature,proof]=close.args;
  const read=(functionName,args=[])=>c.readContract({address:settlement,abi:gate,functionName,args,blockNumber});
  const [business,quoteDigest]=await Promise.all([read('business'),read('quoteDigest',[terms])]);
  const signable={chainId:11155111,settlement,terms,quoteDigest,invoiceTag:proof.signals[0]};
  const [acceptanceDigest,delegate]=await Promise.all([
    read('acceptanceDigest',[quoteDigest,signable.invoiceTag]),read('currentDelegate')
  ]);
  assert.equal(await verifySignature(quoteData(signable,block.timestamp),lenderSignature,
    '0x687428a6fC5dCfE76eE602373b4960035fe2D8e3'),quoteDigest);
  assert.equal(await verifySignature(acceptanceData(signable),agentSignature,delegate),acceptanceDigest);
  const deal={id:'reference',chainId:11155111,quoteDigest,terms,lenderSignature,config:{
    business,issuerX:14055244305785228081133285362552340461524792130245357136176820361743972525916n,
    issuerY:303932848471108007452083691844520979836913019261148595334393175411257875235n,
    asset:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',settlement,verifier:'0x668548386f06431C4cc4268e5Da0f66984807971'
  }};
  const context={deal,proof,now:block.timestamp,blockNumber};
  const verify=(p,at,verifier)=>verifyOnSepolia(c,p,at,verifier);
  const accepted=await validateProof(context,verify);
  assert.equal(agentContext({...deal,proof:accepted,document:'not public'}).document,undefined);
  await assert.rejects(validateProof({...context,deal:{...deal,terms:{...terms,advance:terms.advance+1n}}},verify),/binding/);
  await assert.rejects(validateProof({...context,proof:{...proof,a:[0n,0n]}},verify),/verifier/);
  console.log(JSON.stringify({utc:new Date().toISOString(),block:String(blockNumber),
    original:'accepted',changedAdvance:'rejected',changedProof:'rejected',
    quoteSignature:'matched',acceptanceSignature:'matched'}));
}

main().catch(e=>{console.error(e.shortMessage||e.name);process.exitCode=1;});
