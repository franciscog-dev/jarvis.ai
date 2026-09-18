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
 let period='month';
 function renderPlans(){
 card.innerHTML=`<div class="subscription-head"><div><span class="eyebrow">MAIS JARVIS NO SEU DIA</span><h2>Plano e assinatura</h2><p>${trial?'Teste Plus':active?plan?.name||'Assinatura ativa':'Escolha seu próximo passo'}${end?' · até '+new Date(end).toLocaleDateString('pt-BR'):''}</p></div><div class="subscription-period" role="group" aria-label="Período de assinatura"><button data-period="month" aria-pressed="${period==='month'}">Mensal</button><button data-period="year" aria-pressed="${period==='year'}">Anual · economize</button></div></div><p class="cloud-status">${trial?'Seu teste não tem cobrança automática. São 2 créditos por dia durante sete dias.':active?'Créditos diários renovados à meia-noite de Brasília.':'Seus dados continuam disponíveis para consulta e backup.'}</p><div class="subscription-grid">${plans.map(p=>`<article class="subscription-plan ${p.id==='plus'?'recommended':''}"><span class="plan-badge">${active&&p.id===data?.plan?'Seu plano':p.id==='plus'?'Seu consultor no dia a dia':'Jarvis '+p.name}</span><h3>${p.name}</h3><p>${p.tagline}</p><div class="plan-price">${brl(period==='year'?Math.round(p.annual/12):p.monthly)}<small>/mês</small></div><small>${period==='year'?brl(p.annual)+' cobrados por ano':'Cobrança mensal'}</small><ul>${p.features.filter(f=>!f.includes('7 dias')).map(f=>`<li>${f}</li>`).join('')}</ul><button class="${p.id==='plus'?'primary':'secondary'}" data-subscribe="${p.id}" ${config.enabled?'':'disabled'}>${config.enabled?'Escolher '+p.name:'Em breve'}</button></article>`).join('')}</div><p class="billing-note">${!config.enabled?'A contratação paga está em preparação. Nenhuma assinatura paga está ativa nesta versão.':config.testMode?'Ambiente de teste da Stripe. Use somente dados de teste.':'A cobrança começa na contratação. No anual, o valor integral é cobrado uma vez por ano.'}</p><p class="cloud-status">Uma conversa com ações usa 1 crédito; uma consulta usa 0,5. Créditos adicionais e antecipação ficam em “Ver créditos”.</p><div class="credit-summary"><span>Seus créditos de IA</span><button class="secondary" id="billingCredits">Ver créditos</button></div>${data?.stripe_customer_id?`<button class="secondary" id="portalButton" ${config.enabled?'':'disabled'}>Gerenciar assinatura</button>`:''}`;
 card.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>{period=b.dataset.period;renderPlans()});
 card.querySelectorAll('[data-subscribe]').forEach(b=>b.onclick=()=>open(b,'/api/billing/checkout',{plan:b.dataset.subscribe,period}));
 card.querySelector('#portalButton')?.addEventListener('click',e=>open(e.currentTarget,'/api/billing/portal',{}));
 mountCreditSummary(card.querySelector('#billingCredits'));
 }
 renderPlans();
 async function open(button,path,body){button.disabled=true;try{const response=await fetch(path,{method:'POST',headers:{'content-type':'application/json',...await authHeaders()},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw Error(result.error);const url=new URL(result.url);if(!['checkout.stripe.com','billing.stripe.com'].includes(url.hostname))throw Error('Destino de pagamento inválido.');location.assign(url.href);}catch(e){toast(e.message);button.disabled=false;}}
}
