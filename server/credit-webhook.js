// Runs only after Stripe signature and livemode validation in the Edge Function.
export async function handleCreditEvent(event,rpc){
 const object=event.data?.object;
 if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
  if(object?.metadata?.app!=='jarvis'||object.metadata.kind!=='ai_credit_pack')return;
  if(object.mode!=='payment'||object.payment_status!=='paid')return;
  if(!/^[0-9a-f-]{36}$/i.test(object.client_reference_id||''))throw Error('Missing order');
  await rpc('fulfill_credit_purchase',{order_id:object.client_reference_id,session_id:object.id,payment_intent:typeof object.payment_intent==='string'?object.payment_intent:object.payment_intent?.id,stripe_link_id:typeof object.payment_link==='string'?object.payment_link:object.payment_link?.id,amount_cents:object.amount_total,currency:object.currency,is_live:event.livemode});
 }
 if(event.type==='charge.refunded'&&object?.metadata?.app==='jarvis'&&object.metadata.kind==='ai_credit_pack'){
  await rpc('refund_credit_purchase',{payment_id:typeof object.payment_intent==='string'?object.payment_intent:object.payment_intent?.id,refunded_cents:object.amount_refunded});
 }
}
