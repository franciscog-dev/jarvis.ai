import {mountCreditSummary,openCredits} from './credits.js';
import {supabase,authHeaders} from './cloud.js';
import {plans,brl} from './plans.js';
export async function mountBilling(box,toast){
 if(!box||box.querySelector('#billingCard'))return;
 box.insertAdjacentHTML('beforeend','<div class="card" id="billingCard"><h2>Plano e assinatura</h2><p role="status">Consultando seu plano…</p></div>');
 const card=box.querySelector('#billingCard');
 const [{data,error},config]=await Promise.all([supabase.from('billing_accounts').select('plan,status,trial_ends_at,current_period_end,cancel_at_period_end,stripe_customer_id').maybeSingle(),fetch('/api/billing/config').then(r=>r.json()).catch(()=>({enabled:false}))]);
 if(!card.isConnected)return;
 if(error){card.querySelector('p').textContent='Não foi possível consultar o plano. Atualize a página para tentar novamente.';return;}
 const trial=data?.status==='trialing'&&Date.parse(data.trial_ends_at)>Date.now();
 const active=data?.status==='active'&&Date.parse(data.current_period_end)>Date.now();
 const plan=plans.find(p=>p.id===data?.plan);
 const end=trial?data.trial_ends_at:data?.current_period_end;
 card.innerHTML=`<h2>Plano e assinatura</h2><p>${trial?'Teste Plus':active?plan?.name||'Assinatura ativa':'Escolha seu plano'}${end?' · até '+new Date(end).toLocaleDateString('pt-BR'):''}</p><p class="cloud-status">${trial?'Seu teste não tem cobrança automática. São 2 créditos por dia durante os sete dias.':active?'Cota diária de IA renovada à meia-noite de Brasília.':'Seus dados continuam disponíveis para consulta e backup.'}</p>${!config.enabled?'<p class="cloud-status">A contratação paga está em preparação. Nenhuma cobrança está ativa nesta versão.</p>':`<p class="cloud-status">${config.testMode?'Ambiente de teste da Stripe. Use somente dados de teste.':'Ao assinar agora, a cobrança começa imediatamente. O plano anual é cobrado integralmente uma vez por ano.'}</p>`}<div class="billing-controls"><label>Plano<select id="billingPlan">${plans.map(p=>`<option value="${p.id}" ${p.id===(data?.plan||'plus')?'selected':''}>${p.name} · ${brl(p.monthly)}/mês ou ${brl(p.annual)}/ano</option>`).join('')}</select></label><label>Período<select id="billingPeriod"><option value="month">Mensal</option><option value="year">Anual · pagamento único por ano</option></select></label></div><div class="account-actions"><button class="primary" id="checkoutButton" ${config.enabled?'':'disabled'}>Continuar na Stripe</button>${data?.stripe_customer_id?`<button class="secondary" id="portalButton" ${config.enabled?'':'disabled'}>Gerenciar assinatura</button>`:''}</div>`;
 async function open(button,path,body){button.disabled=true;try{const response=await fetch(path,{method:'POST',headers:{'content-type':'application/json',...await authHeaders()},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw Error(result.error);const url=new URL(result.url);if(!['checkout.stripe.com','billing.stripe.com'].includes(url.hostname))throw Error('Destino de pagamento inválido.');location.assign(url.href);}catch(e){toast(e.message);button.disabled=false;}}
 card.insertAdjacentHTML('afterbegin','<div class="credit-summary"><span>Créditos da IA</span><button class="secondary" id="billingCredits">Ver créditos</button></div>');
 mountCreditSummary(card.querySelector('#billingCredits'));
 card.querySelector('#checkoutButton').onclick=e=>open(e.target,'/api/billing/checkout',{plan:card.querySelector('#billingPlan').value,period:card.querySelector('#billingPeriod').value});
 card.querySelector('#portalButton')?.addEventListener('click',e=>open(e.target,'/api/billing/portal',{}));
}
