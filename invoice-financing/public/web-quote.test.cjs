const {test}=require('node:test');
const assert=require('node:assert/strict');

test('quote preview uses canonical terms and proof attachment sends only an exact public proof',async()=>{
  const {createParticipantFlow}=await import('./web/participant.mjs');
  const recipient='0x'+'a1'.repeat(20), pairingId='0x'+'b2'.repeat(32);
  const authorization={request:{exporter:recipient}};
  const terms={recipient,advance:'1000000',amountIn:'100000000000000',deadline:'2010000000',nonce:'101'};
  const quote={typed:{message:terms},quoteDigest:'0x'+'22'.repeat(32)};
  const calls=[],flow=createParticipantFlow({post:async(...args)=>{calls.push(args);return quote;}});
  assert.deepEqual(await flow.quote(authorization,pairingId,{advance:'1',amountIn:'100000000000000',
    deadline:'2010000000',nonce:'101'}),quote);
  const proof={a:['1','2'],b:[['3','4'],['5','6']],c:['7','8'],signals:Array(9).fill('9')};
  const lenderSignature={v:27,r:'0x'+'12'.repeat(32),s:'0x'+'13'.repeat(32)};
  const dealId='sep-demo-1';
  await assert.rejects(flow.attach(authorization,pairingId,quote,dealId,lenderSignature,{...proof,witness:'private'}),/public proof/i);
  await assert.rejects(flow.attach(authorization,pairingId,quote,dealId,lenderSignature,{...proof,signals:['1']}),/public proof/i);
  await flow.attach(authorization,pairingId,quote,dealId,lenderSignature,proof);
  assert.deepEqual(calls,[['/participant/quote',{authorization,pairingId,terms}],
    ['/participant/attach',{authorization,pairingId,terms,dealId,lenderSignature,proof}]]);
});
