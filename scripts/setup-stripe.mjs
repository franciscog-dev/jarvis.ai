// Run only in a trusted server shell with STRIPE_SECRET_KEY injected.
// No secrets are read from or written to the repository.
import Stripe from 'stripe';
import {plans} from '../public/plans.js';
const key=process.env.STRIPE_SECRET_KEY;
if(!key)throw Error('Configure STRIPE_SECRET_KEY in this secure shell.');
if(!/^([sr]k)_test_/.test(key)&&process.env.JARVIS_ALLOW_LIVE_SETUP!=='true')throw Error('Use a test key first. Live setup requires JARVIS_ALLOW_LIVE_SETUP=true.');
const stripe=new Stripe(key);
const products=await stripe.products.list({active:true,limit:100});
for(const plan of plans){
 const product=products.data.find(p=>p.metadata.jarvis_plan===plan.id)||await stripe.products.create({name:`Jarvis ${plan.name}`,description:plan.tagline,metadata:{jarvis_plan:plan.id}},{idempotencyKey:`jarvis-product-v1-${plan.id}`});
 for(const period of ['month','year']){
  const lookup=`jarvis_${plan.id}_${period}_v1`;
  const existing=await stripe.prices.list({lookup_keys:[lookup],active:true,limit:1});
  const amount=period==='month'?plan.monthly:plan.annual;
  let price=existing.data[0];
  if(price&&(price.unit_amount!==amount||price.currency!=='brl'||price.recurring?.interval!==period))throw Error('Existing lookup key has different terms: '+lookup);
  price ||= await stripe.prices.create({product:product.id,unit_amount:amount,currency:'brl',recurring:{interval:period},lookup_key:lookup},{idempotencyKey:lookup});
  console.log(`STRIPE_PRICE_${plan.id.toUpperCase()}_${period.toUpperCase()}=${price.id}`);
 }
}
