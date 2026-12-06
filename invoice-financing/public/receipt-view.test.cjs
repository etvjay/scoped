const {test}=require('node:test');
const assert=require('node:assert/strict');
const {renderReceipt}=require('./receipt-view.cjs');
const {toHex}=require('viem');

test('receipt displays the verified reference timeline without private inputs',()=>{
  const address=n=>toHex(n,{size:20}),hash=n=>toHex(n,{size:32});
  const data={quote:hash(1),proofDigest:hash(2),settlement:address(1),governed:address(2),
    oldDelegate:address(3),newDelegate:address(4),rotation:{hash:hash(3),blockNumber:10n},
    denied:{hash:hash(4),blockNumber:11n,internalId:4n,bloxStatus:6},
    settled:{hash:hash(5),blockNumber:12n,internalId:5n,bloxStatus:5,payout:1000000n},
    swap:{pool:address(5),input:100000000000000n,output:4667678n},
    witness:'never print me'};
  const html=renderReceipt(data);
  for(const value of ['Historical reference run','1 USDC','4.667678 USDC',hash(1),hash(2),hash(3),hash(4),hash(5)])
    assert.ok(html.includes(value),value);
  assert.doesNotMatch(html,/never print me/);
  assert.throws(()=>renderReceipt({...data,denied:{...data.denied,bloxStatus:5}}),/outcome/);
  assert.throws(()=>renderReceipt({...data,quote:'<script>'}),/hash/);
});
