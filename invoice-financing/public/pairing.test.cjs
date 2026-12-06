const test=require('node:test');
const assert=require('node:assert/strict');
const {createPairingLookup}=require('./pairing.cjs');
const artifact=require('../../out/TenantClose.sol/TenantClose.json');

test('only matching, same-block namespace, governed account and settlement make a pairing usable',async()=>{
  const exporter='0x0000000000000000000000000000000000000011',
    lenderOwner='0x0000000000000000000000000000000000000012',
    governed='0x0000000000000000000000000000000000000013',
    settlement='0x0000000000000000000000000000000000000014',
    exporterRegistry='0x0000000000000000000000000000000000000015',
    pairingId='0x'+'11'.repeat(32);
  const record={mode:'byo',exporter,exporterLabel:'fresh',lenderOwner,issuerX:1n,issuerY:2n,
    settlement:{step:{nonce:7},hash:'0x'+'23'.repeat(32)}};
  let status='success';
  const lookup=createPairingLookup({artifact,getRecord:id=>id===pairingId?record:null,
    readExporter:async(_,block)=>{assert.equal(block,45n);return {state:'registered',exporterRegistry};},
    readGoverned:async(_,__,block)=>{assert.equal(block,45n);return {state:'minted',pairingId,governed};},
    readSettlement:async(_,{input,step,hash,blockNumber})=>{
      assert.equal(blockNumber,45n);assert.equal(input.pairing.governed,governed);
      assert.equal(input.namespace.exporterRegistry,exporterRegistry);
      assert.equal(step,record.settlement.step);assert.equal(hash,record.settlement.hash);
      return {status,settlement,business:3n};
    }});
  const pair=await lookup(pairingId,45n);
  assert.equal(pair.config.settlement,settlement);
  assert.equal(pair.config.business,3n);
  assert.equal(pair.exporterName,'fresh.invoice-financing-sandbox.eth');
  status='pending';
  assert.equal(await lookup(pairingId,45n),null);
  assert.equal(await lookup('other',45n),null);
});
