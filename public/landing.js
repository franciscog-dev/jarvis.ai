if(/access_token=|error=|error_code=/.test(location.hash))location.replace('/app'+location.hash);
import {plans,brl} from './plans.js';
const grid=document.querySelector('#planGrid');
function renderPlans(period='month'){
  grid.innerHTML=plans.map(p=>`<article class="plan ${p.id==='plus'?'featured':''}">${p.id==='plus'?'<div class="plan-ribbon">O PONTO DE PARTIDA RECOMENDADO</div>':''}<p class="plan-name">${p.name}</p><p>${p.tagline}</p><div class="price">${brl(period==='month'?p.monthly:Math.round(p.annual/12))}<small>/mês${period==='year'?' equivalente':''}</small></div><p class="price-detail">${period==='year'?`${brl(p.annual)} cobrados uma vez por ano`:'Cobrança mensal · renovação automática'}</p><a class="${p.id==='plus'?'button':'outline-button'}" href="/app?auth=signup&plan=${p.id}&period=${period}">${p.id==='plus'?'Experimentar 7 dias grátis':'Começar pelo teste Plus'} <b>↗</b></a><ul>${p.features.map(f=>`<li>${f}</li>`).join('')}</ul></article>`).join('');
  document.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===period)));
}
document.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>renderPlans(b.dataset.period));renderPlans();
const examples={installment:'Jarvis identifica o valor total, a quantidade de parcelas e a primeira data. Depois de salvar, confirma os lançamentos e mostra quando a compra termina.',reminder:'Informe o que lembrar e quando. O Jarvis cria o lembrete para aparecer enquanto você usa o aplicativo.',income:'Uma receita de R$ 60 é registrada como recebida. O saldo confirmado é atualizado depois do salvamento.'};
document.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>{document.querySelector('#demoAnswer').textContent=examples[b.dataset.demo];document.querySelectorAll('[data-demo]').forEach(x=>x.classList.toggle('selected',x===b));});
