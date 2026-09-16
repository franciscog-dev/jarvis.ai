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

const motionButton=document.querySelector('.motion-toggle');
const preference=matchMedia('(prefers-reduced-motion: reduce)');
let paused=preference.matches,timer=null,exampleIndex=0,heroVisible=true;
const examplesAnimated=[
 ['Recebi R$ 60 do trabalho hoje. Pode lançar?','Receita de R$ 60 registrada como recebida. Um pouco menos de trabalho para você.'],
 ['Comprei uma cadeira de R$ 600 em 3 vezes.','Três parcelas de R$ 200 organizadas. Você já consegue ver o impacto nos próximos meses.'],
 ['Me lembre da internet amanhã às 9h.','Lembrete salvo para amanhã, às 9h. Quando você estiver no app, eu aviso.']
];
function applyMotion(){
 document.documentElement.classList.toggle('effects-paused',paused);
 document.documentElement.classList.toggle('motion-on',!paused);
 motionButton.setAttribute('aria-pressed',String(paused));motionButton.setAttribute('aria-label',paused?'Ativar animações':'Pausar animações');motionButton.firstChild.textContent=paused?'▶ ':'Ⅱ ';
 clearTimeout(timer);document.querySelector('.chat-float').classList.remove('is-typing');
 if(!paused&&!document.hidden&&heroVisible)timer=setTimeout(cycleExample,6000);
}
function cycleExample(){if(paused||document.hidden||!heroVisible)return;const bubble=document.querySelector('.chat-float');exampleIndex=(exampleIndex+1)%examplesAnimated.length;const [question,answer]=examplesAnimated[exampleIndex];bubble.querySelector('.chat-user').textContent=question;bubble.classList.add('is-typing');timer=setTimeout(()=>{bubble.querySelector('.chat-answer p').textContent=answer;bubble.classList.remove('is-typing');if(!paused)timer=setTimeout(cycleExample,6500);},1100);}
motionButton.onclick=()=>{paused=!paused;applyMotion()};preference.addEventListener('change',e=>{paused=e.matches;applyMotion()});
const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target)}}),{threshold:.08});
document.querySelectorAll('.section-heading,.steps article,.bento article,.security-core,.control-grid>div:last-child,.plan,.faq-list,.final-cta').forEach(el=>{el.classList.add('reveal');revealObserver.observe(el)});
new IntersectionObserver(([entry])=>{heroVisible=entry.isIntersecting;applyMotion()},{threshold:0}).observe(document.querySelector('.hero-scene'));
document.addEventListener('visibilitychange',()=>{document.documentElement.classList.toggle('page-hidden',document.hidden);applyMotion()});
if(matchMedia('(hover:hover) and (pointer:fine)').matches)document.querySelectorAll('.bento article').forEach(card=>card.addEventListener('pointermove',event=>{const rect=card.getBoundingClientRect();card.style.setProperty('--pointer-x',event.clientX-rect.left+'px');card.style.setProperty('--pointer-y',event.clientY-rect.top+'px')}));
let scrollQueued=false;addEventListener('scroll',()=>{if(scrollQueued)return;scrollQueued=true;requestAnimationFrame(()=>{const total=document.documentElement.scrollHeight-innerHeight;document.querySelector('.reading-progress').style.transform=`scaleX(${total>0?scrollY/total:0})`;scrollQueued=false})},{passive:true});
applyMotion();
