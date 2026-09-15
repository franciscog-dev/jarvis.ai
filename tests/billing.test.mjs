import {test} from 'node:test';import assert from 'node:assert/strict';
import {priceFor,billing} from '../server/billing.js';
import {plans} from '../public/plans.js';
test('checkout uses whitelisted server price IDs and is disabled without secrets',async()=>{
 assert.equal(priceFor({STRIPE_PRICE_PLUS_YEAR:'price_example'},'plus','year'),'price_example');
 assert.equal(priceFor({},'admin','month'),null);
 const response=await billing(new Request('https://jarvis.invalid/api/billing/checkout',{method:'POST'}),{});
 assert.equal(response.status,503);
});
test('annual prices represent exactly ten monthly payments, never installment prices',()=>{
 for(const p of plans)assert.equal(p.annual,p.monthly*10);
});
