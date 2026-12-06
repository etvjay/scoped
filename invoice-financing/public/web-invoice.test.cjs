const {test}=require('node:test');
const assert=require('node:assert/strict');

test('invoice issuance uses canonical base units and printable review omits private proving fields',async()=>{
  const {createParticipantFlow,invoiceReview}=await import('./web/participant.mjs');
  const authorization={request:{exporter:'0x'+'01'.repeat(20)}};
  const pairingId='0x'+'aa'.repeat(32);
  const credential={invoiceId:'31',business:'19',face:'1250000',asset:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    issuerX:'12344321',issuerY:'43211234',rX:'7654567',rY:'890098',s:'67766776'};
  const calls=[],flow=createParticipantFlow({post:async(...args)=>{calls.push(args);return {credential};}});
  assert.deepEqual(await flow.issue(authorization,pairingId,'1.25'),{credential});
  assert.deepEqual(calls,[['/participant/issue',{authorization,pairingId,face:'1250000'}]]);
  await assert.rejects(flow.issue(authorization,pairingId,'0.0000001'),/face value/i);
  await assert.rejects(flow.issue(authorization,pairingId,'18446744073709.551616'),/face value/i);
  assert.equal(calls.length,1);
  const display=invoiceReview(credential);
  assert.match(display,/Synthetic invoice/);
  assert.match(display,/1\.25 test USDC/);
  assert.match(display,/No real payment is due/);
  for(const key of ['issuerX','issuerY','rX','rY','s'])assert.ok(!display.includes(credential[key]));
});
