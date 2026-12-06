const {createHash}=require('node:crypto');
const network='hedera:testnet';
const id=/^0\.0\.[1-9]\d*$/;
const decode=header=>JSON.parse(Buffer.from(header??'','base64').toString('utf8'));
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64');

async function payHedera(config,approval,{fetcher=fetch,emit=console.log,sign=signPayment}={}) {
  const {endpoint,payer,payTo,feePayer,amount}=config;
  const url=new URL(endpoint);
  if (url.protocol!=='https:'||url.username||url.password||url.hash||
      ![payer,payTo,feePayer].every(value=>id.test(value))||
      new Set([payer,payTo,feePayer]).size!==3||typeof amount!=='string'||
      !/^[1-9]\d{0,7}$/.test(amount)) throw new Error('Invalid approved Hedera payment terms');
  const options=()=>({redirect:'error',signal:AbortSignal.timeout(15000)});
  const first=await fetcher(url,options());
  await first.body?.cancel();
  if (first.status!==402) throw new Error('Endpoint did not issue a payment challenge');
  const challenge=decode(first.headers.get('payment-required'));
  const accepted=challenge.accepts?.find(r=>r.scheme==='exact'&&r.network===network&&
    r.asset==='0.0.0'&&r.amount===amount&&r.payTo===payTo&&r.extra?.feePayer===feePayer&&
    (!r.extra.assetTransferMethod||r.extra.assetTransferMethod==='cryptoTransfer')&&
    Number.isInteger(r.maxTimeoutSeconds)&&r.maxTimeoutSeconds>0&&r.maxTimeoutSeconds<=120);
  if (challenge.x402Version!==2||!accepted||challenge.resource?.url!==url.href)
    throw new Error('Challenge does not match the approved Hedera terms');
  const plan={endpoint:url.href,network,payer,payTo,feePayer,amount,accepted};
  const digest=createHash('sha256').update(JSON.stringify(plan)).digest('hex');
  if (!approval) { emit({step:'hedera',state:'approval-required',plan,digest}); return; }
  if (approval!=='--approve='+digest) throw new Error('Hedera approval digest mismatch');
  const {signature,transactionId}=await sign(payer,accepted,challenge.resource);
  const explorer='https://hashscan.io/testnet/transaction/'+transactionId.replace('@','-').replace(/\.(\d+)$/,'-$1');
  const event={step:'hedera',network,transactionId,explorer};
  emit({...event,state:'submitting'});
  try {
    const paid=await fetcher(url,{...options(),headers:{'PAYMENT-SIGNATURE':signature}});
    await paid.body?.cancel();
    const response=decode(paid.headers.get('payment-response'));
    if (!paid.ok||response.success!==true||response.network!==network||response.transaction!==transactionId)
      throw new Error();
  } catch {
    emit({...event,state:'unverified'});
    throw new Error('Hedera settlement unverified; inspect the transaction ID before retrying');
  }
  emit({...event,state:'facilitator-confirmed'});
}

async function signPayment(payer,accepted,resource) {
  const {createClientHederaSigner,ExactHederaScheme,PrivateKey,Transaction}=require('@x402/hedera');
  const key=process.env.HEDERA_PRIVATE_KEY?.replace(/^0x/,'');
  if (!/^[a-f\d]{64}$/i.test(key??'')) throw new Error('Set HEDERA_PRIVATE_KEY');
  const scheme=new ExactHederaScheme(createClientHederaSigner(payer,PrivateKey.fromStringECDSA(key)));
  const partial=await scheme.createPaymentPayload(2,accepted);
  const tx=Transaction.fromBytes(Buffer.from(partial.payload.transaction,'base64'));
  return {signature:encode({...partial,accepted,resource}),transactionId:tx.transactionId.toString()};
}
module.exports={payHedera,signPayment};
