import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Stripe from 'stripe';
import {handleCreditEvent} from '../server/credit-webhook.js';
test('Stripe signatures reject changed content and expired events',()=>{
 const stripe=new Stripe('test-only'),secret='unit-test-signing-secret';
 const payload=JSON.stringify({id:'evt_test',type:'checkout.session.completed'});
 const header=stripe.webhooks.generateTestHeaderString({payload,secret});
 assert.equal(stripe.webhooks.constructEvent(payload,header,secret).id,'evt_test');
 assert.throws(()=>stripe.webhooks.constructEvent(payload+' ',header,secret));
 const stale=stripe.webhooks.generateTestHeaderString({payload,secret,timestamp:1});
 assert.throws(()=>stripe.webhooks.constructEvent(payload,stale,secret));
});
test('only paid credit sessions reach fulfillment and refunds use cumulative amounts',async()=>{
 const calls=[],rpc=async(name,args)=>calls.push({name,args});
 const object={metadata:{app:'jarvis',kind:'ai_credit_pack'},mode:'payment',payment_status:'unpaid',client_reference_id:'00000000-0000-4000-8000-000000000001',id:'cs_test',payment_intent:'pi_test',payment_link:'plink_test',amount_total:100,currency:'brl'};
 const event={type:'checkout.session.completed',livemode:false,data:{object}};
 await handleCreditEvent(event,rpc);assert.equal(calls.length,0);
 object.payment_status='paid';await handleCreditEvent(event,rpc);
 assert.equal(calls[0].name,'fulfill_credit_purchase');assert.equal(calls[0].args.amount_cents,100);
 await handleCreditEvent({type:'charge.refunded',data:{object:{metadata:object.metadata,payment_intent:'pi_test',amount_refunded:50}}},rpc);
 assert.equal(calls[1].args.refunded_cents,50);
 assert.equal(await readFile(new URL('../server/credit-webhook.js',import.meta.url),'utf8'),await readFile(new URL('../supabase/functions/stripe-credits/credit-webhook.js',import.meta.url),'utf8'));
});
