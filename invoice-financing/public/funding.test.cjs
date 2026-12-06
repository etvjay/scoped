const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const v = require('viem');
const {openBudget,planOwnFunding,WETH,MAX_INPUT} = require('./funding.cjs');

const address=n=>v.getAddress(v.toHex(n,{size:20}));
const amount=MAX_INPUT;
function budget(t, options={}) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'invoice-budget-'));
  t.after(()=>fs.rmSync(dir,{recursive:true}));
  const file=path.join(dir,'sandbox.db');
  const opts={file,cap:amount,treasury:address(9),cooldownSeconds:120,...options};
  const open=()=>{const b=openBudget(opts);t.after(()=>b.close());return b;};
  return {open};
}
const reservation=(n,requestId=`request-${n}`)=>({
  requestId,pairingId:`pair-${n}`,exporter:address(n),governed:address(n+10),amount,expiresAt:200
});
const txHash=v.toHex(1,{size:32});

test('BYO creates exact wrap and transfer calls without a sandbox',()=>{
  const [wrap,transfer]=planOwnFunding({
    chainId:11155111,lenderOwner:address(1),governed:address(2),amount
  });
  assert.deepEqual(wrap,{chainId:11155111,from:address(1),to:WETH,data:'0xd0e30db0',value:amount});
  assert.equal(transfer.to,WETH);
  assert.equal(transfer.value,0n);
  assert.deepEqual(v.decodeFunctionData({abi:v.parseAbi(['function transfer(address,uint256)']),data:transfer.data}).args,[address(2),amount]);
  assert.throws(()=>planOwnFunding({chainId:1,lenderOwner:address(1),governed:address(2),amount}),/Sepolia/);
});

test('independent database handles share the cap and idempotency state',t=>{
  const {open}=budget(t), a=open(), b=open();
  const first=a.reserve(reservation(1),100);
  assert.deepEqual(b.reserve(reservation(1),101),first);
  assert.throws(()=>b.reserve(reservation(2,'request-1'),101),/conflict/);
  assert.throws(()=>b.reserve(reservation(2),101),/capacity/);
  assert.throws(()=>b.reserve({...reservation(1,'new'),expiresAt:210},101),/active/);
  assert.equal(b.committed(),amount);
});

test('pending submission cannot expire or release budget; receipt and receipt effects are required',t=>{
  const b=budget(t).open(), id=b.reserve(reservation(1),100).requestId;
  b.beginFunding(id,101);
  assert.equal(b.get(id).state,'funding_unknown');
  assert.throws(()=>b.expire(id,250),/transition/);
  assert.throws(()=>b.confirmFunding(id,{hash:txHash,from:address(9),to:address(11),amount:amount-1n}),/receipt/);
  assert.equal(b.committed(),amount);
  b.confirmFunding(id,{hash:txHash,from:address(9),to:address(11),amount});
  b.markSpent(id);
  assert.equal(b.committed(),amount);
  assert.throws(()=>b.confirmReclaim(id,{hash:txHash,from:address(11),to:address(9),amount},300),/transition/);
});

test('expiry frees only unfunded reservations, and reclaim must go back to treasury',t=>{
  const b=budget(t).open();
  b.reserve(reservation(1),100);
  assert.throws(()=>b.expire('request-1',199),/expiry/);
  b.expire('request-1',200);
  assert.equal(b.committed(),0n);
  assert.throws(()=>b.reserve({...reservation(1,'new'),expiresAt:400},210),/cooldown/);
  const other={...reservation(2),expiresAt:400};
  b.reserve(other,211);b.beginFunding(other.requestId,212);
  b.confirmFunding(other.requestId,{hash:txHash,from:address(9),to:address(12),amount});
  const receipt={hash:v.toHex(2,{size:32}),from:address(12),to:address(9),amount};
  assert.throws(()=>b.confirmReclaim(other.requestId,receipt,399),/expiry/);
  assert.throws(()=>b.confirmReclaim(other.requestId,{...receipt,to:address(2)},401),/receipt/);
  b.confirmReclaim(other.requestId,receipt,401);
  assert.equal(b.committed(),0n);
});
