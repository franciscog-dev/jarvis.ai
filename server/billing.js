import Stripe from 'stripe';
const appUrl='https://mes-claro-pessoal.franciscogabr-contat.chatgpt.site';
const db='https://slpsmklvdvibbtqbedxm.supabase.co';
const publicKey='sb_publishable_IAZEALct2itx9tvNvunYwQ_nbm62L6p';
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const allowedPlans=['essential','plus','pro'];
export function priceFor(env,plan,period){if(!allowedPlans.includes(plan)||!['month','year'].includes(period))return null;return env[`STRIPE_PRICE_${plan.toUpperCase()}_${period.toUpperCase()}`]||null;}
function ready(env){return env.BILLING_ENABLED==='true'&&env.STRIPE_SECRET_KEY&&env.STRIPE_WEBHOOK_SECRET&&env.SUPABASE_SERVICE_ROLE_KEY&&allowedPlans.every(p=>priceFor(env,p,'month')&&priceFor(env,p,'year'));}
const stripeClient=env=>new Stripe(env.STRIPE_SECRET_KEY,{httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:2});
async function rows(env,query,{authorization,method='GET',body}={}){
 const token=authorization||`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`;
 const response=await fetch(`${db}/rest/v1/${query}`,{method,headers:{authorization:token,apikey:authorization?publicKey:env.SUPABASE_SERVICE_ROLE_KEY,'content-type':'application/json',prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{})});
 const result=await response.json().catch(()=>null);if(!response.ok)throw Error('Não foi possível consultar a assinatura.');return result;
}
async function userAuth(request){
 const authorization=request.headers.get('authorization');if(!authorization?.startsWith('Bearer '))return null;
 const response=await fetch(db+'/auth/v1/user',{headers:{authorization,apikey:publicKey}});if(!response.ok)return null;
 const user=await response.json();return user.email_confirmed_at?{user,authorization}:null;
}
export async function billing(request,env){
 const path=new URL(request.url).pathname;
 if(path==='/api/billing/config')return reply({enabled:Boolean(ready(env)),testMode:/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY||'')||false});
 if(!ready(env))return reply({error:'As assinaturas pagas ainda não foram ativadas. Você pode experimentar o Plus gratuitamente, sem cartão.'},503);
 const stripe=stripeClient(env);
 try{
  if(path==='/api/billing/webhook'){
   if(request.method!=='POST')return reply({error:'Método não permitido.'},405);
   const body=await request.text();if(body.length>1000000)return reply({error:'Pedido muito grande.'},413);
   let event;try{event=await stripe.webhooks.constructEventAsync(body,request.headers.get('stripe-signature'),env.STRIPE_WEBHOOK_SECRET,undefined,Stripe.createSubtleCryptoProvider());}catch{return reply({error:'Assinatura inválida.'},400);}
   if(['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'].includes(event.type)){
    // Fetch current state so delivery order cannot restore stale access.
    const sub=await stripe.subscriptions.retrieve(event.data.object.id);
    const userId=sub.metadata.jarvis_user_id;
    const priceId=sub.items.data[0]?.price?.id;
    const plan=allowedPlans.find(p=>['month','year'].some(period=>priceFor(env,p,period)===priceId));
    if(!/^[\da-f-]{36}$/i.test(userId||'')||!allowedPlans.includes(plan))return reply({error:'Assinatura sem vínculo válido.'},400);
    const account=await rows(env,`billing_accounts?user_id=eq.${userId}&select=stripe_customer_id`);
    const customer=typeof sub.customer==='string'?sub.customer:sub.customer.id;
    if(account?.[0]?.stripe_customer_id!==customer)return reply({error:'Cliente não corresponde à conta.'},400);
    const periodEnd=Math.max(...sub.items.data.map(i=>i.current_period_end||0));
    await rows(env,'rpc/apply_billing_event',{method:'POST',body:{event_id:event.id,event_created:event.created,target_user:userId,new_plan:plan,new_status:sub.status,customer_id:customer,subscription_id:sub.id,period_end:periodEnd?new Date(periodEnd*1000).toISOString():null,cancel_pending:sub.cancel_at_period_end}});
   }
   return reply({received:true});
  }
  if(request.method!=='POST')return reply({error:'Método não permitido.'},405);
  const auth=await userAuth(request);if(!auth)return reply({error:'Entre na conta para continuar.'},401);
  const [account]=await rows(env,`billing_accounts?user_id=eq.${auth.user.id}&select=*`,{authorization:auth.authorization});
  if(!account)return reply({error:'Conclua os primeiros passos antes de contratar.'},409);
  if(path==='/api/billing/portal'){
   if(!account?.stripe_customer_id)return reply({error:'Você ainda não tem uma assinatura paga.'},409);
   const session=await stripe.billingPortal.sessions.create({customer:account.stripe_customer_id,return_url:appUrl+'/app?billing=return'});
   return reply({url:session.url});
  }
  if(path!=='/api/billing/checkout')return reply({error:'Não encontrado.'},404);
  const input=await request.json(),price=priceFor(env,input.plan,input.period);if(!price)return reply({error:'Plano ou período inválido.'},400);
  if(account?.stripe_subscription_id&&!['canceled','incomplete_expired'].includes(account.status))return reply({error:'Você já possui uma assinatura. Use Gerenciar assinatura para evitar cobranças duplicadas.'},409);
  let customer=account?.stripe_customer_id;
  if(!customer){
   const created=await stripe.customers.create({email:auth.user.email,metadata:{jarvis_user_id:auth.user.id}},{idempotencyKey:'jarvis-customer-'+auth.user.id});customer=created.id;
   await rows(env,`billing_accounts?user_id=eq.${auth.user.id}`,{method:'PATCH',body:{stripe_customer_id:customer}});
  }
  // One open checkout per user; switching plans first expires the previous one.
  const sessions=await stripe.checkout.sessions.list({customer,status:'open',limit:10});
  const matching=sessions.data.find(s=>s.metadata?.jarvis_plan===input.plan&&s.metadata?.jarvis_period===input.period);
  if(matching)return reply({url:matching.url});
  for(const session of sessions.data)await stripe.checkout.sessions.expire(session.id);
  const session=await stripe.checkout.sessions.create({mode:'subscription',integration_identifier:'jarvis_subscription_xqkpmvsa',customer,line_items:[{price,quantity:1}],client_reference_id:auth.user.id,metadata:{jarvis_plan:input.plan,jarvis_period:input.period},subscription_data:{metadata:{jarvis_user_id:auth.user.id,jarvis_plan:input.plan}},success_url:appUrl+'/app?billing=success',cancel_url:appUrl+'/app?billing=canceled',locale:'pt-BR',allow_promotion_codes:false},{idempotencyKey:`jarvis-checkout-${auth.user.id}-${input.plan}-${input.period}-${Math.floor(Date.now()/60000)}`});
  return reply({url:session.url});
 }catch{return reply({error:'Não foi possível abrir a cobrança agora. Nenhum acesso foi liberado sem confirmação da Stripe.'},502);}
}
