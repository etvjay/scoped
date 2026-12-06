const {formatUnits,getAddress,isHash}=require('viem');

const explorer='https://sepolia.etherscan.io';
function hash(value){
  if(!isHash(value))throw Error('Invalid receipt hash');
  return value;
}
const tx=(value,label)=>`<a href="${explorer}/tx/${hash(value)}">${label}</a>`;
const account=value=>`<a href="${explorer}/address/${getAddress(value)}">${getAddress(value)}</a>`;
const number=value=>{
  if(typeof value!=='bigint'||value<0n)throw Error('Invalid receipt number');
  return String(value);
};
const amount=(value,decimals)=>formatUnits(BigInt(number(value)),decimals);

function renderReceipt({quote,proofDigest,settlement,governed,oldDelegate,newDelegate,rotation,denied,settled,swap}){
  if(denied.bloxStatus!==6||settled.bloxStatus!==5||settled.payout<=0n||swap.output<settled.payout||
    rotation.blockNumber>denied.blockNumber||denied.blockNumber>=settled.blockNumber||
    getAddress(oldDelegate)===getAddress(newDelegate))throw Error('Invalid receipt outcome');
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Invoice financing | Sepolia reference receipt</title>
<style>
body{font:1rem/1.55 system-ui,sans-serif;max-width:46rem;margin:3rem auto;padding:0 1.25rem;color:#122c30;background:#f7faf9}
li{margin:1rem 0} a{color:#075d62} code,dd{overflow-wrap:anywhere} dd{margin:0 0 .75rem}
</style>
<main>
<p>Ethereum Sepolia · Chain 11155111 · Historical reference run</p>
<h1>Replace the agent, keep the deal</h1>
<p>The delegate changed. The lender quote and Groth16 proof did not. This is not a fresh-tenant payout.</p>
<ol>
<li><strong>Delegate replaced</strong> · block ${number(rotation.blockNumber)}
<p>${account(oldDelegate)} → ${account(newDelegate)}</p>${tx(rotation.hash,'Verify rotation')}</li>
<li><strong>Old acceptance denied</strong> · block ${number(denied.blockNumber)}
<p>Bloxchain internal transaction ${number(denied.internalId)}, status 6. No exporter payout.</p>${tx(denied.hash,'Verify denial')}</li>
<li><strong>Replacement settled · ${amount(settled.payout,6)} USDC</strong> · block ${number(settled.blockNumber)}
<p>Bloxchain internal transaction ${number(settled.internalId)}, status 5. The exporter received the signed advance.</p>${tx(settled.hash,'Verify close and payout')}</li>
</ol>
<h2>Deal evidence</h2>
<dl><dt>Quote digest</dt><dd><code>${hash(quote)}</code></dd>
<dt>Proof digest (ABI-encoded Groth16 proof and public signals)</dt><dd><code>${hash(proofDigest)}</code></dd>
<dt>Settlement</dt><dd>${account(settlement)}</dd>
<dt>Governed lender account</dt><dd>${account(governed)}</dd>
<dt>Uniswap v3 pool</dt><dd>${account(swap.pool)}</dd>
<dt>Swap</dt><dd>${amount(swap.input,18)} WETH → ${amount(swap.output,6)} USDC (${amount(swap.output-settled.payout,6)} USDC surplus)</dd></dl>
</main></html>`;
}

module.exports={renderReceipt};
