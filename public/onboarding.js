import {supabase,loadWorkspace} from './cloud.js';
import {brl} from './plans.js';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function needsOnboarding(data){return data.settings?.onboarding?.version!==1;}
export function mountOnboarding(data,onComplete){
  let step=0,busy=false;
  const draft={name:'',goal:'organize',opening:'',theme:document.documentElement.dataset.theme||'dark'};
  const goals={organize:'Organizar meu dia a dia',debt:'Colocar as dívidas em ordem',forecast:'Planejar os próximos meses'};
  const existing=data.transactions.length||data.opening!==0;
  function draw(){
    const app=document.querySelector('#app');
    const bodies=[`<p class="eyebrow">BEM-VINDO AO JARVIS</p><h1>Vamos começar<br>pelo que importa.</h1><p>Três passos rápidos para deixar este espaço com a sua cara.</p><label>Como posso chamar você?<input name="name" autocomplete="given-name" maxlength="60" placeholder="Seu primeiro nome" value="${escape(draft.name)}"></label><fieldset class="onboard-goals"><legend>O que você quer resolver primeiro?</legend>${Object.entries(goals).map(([key,label])=>`<label><input type="radio" name="goal" value="${key}" ${draft.goal===key?'checked':''}><span>${label}</span></label>`).join('')}</fieldset>`,
    `<p class="eyebrow">SEU PONTO DE PARTIDA</p><h1>Onde você<br>está hoje?</h1><p>${existing?'Seus dados existentes serão preservados.':'Se quiser, informe o saldo disponível antes dos seus primeiros lançamentos. Você pode ajustar depois.'}</p>${existing?`<div class="onboard-summary"><small>Saldo inicial já registrado</small><strong>${brl(data.opening)}</strong><p>${data.transactions.length} lançamento(s) preservado(s).</p></div>`:`<label>Saldo inicial (opcional)<div class="onboard-money"><span>R$</span><input name="opening" inputmode="decimal" placeholder="0,00" value="${escape(draft.opening)}"></div><small>Não inclua o que ainda espera receber. Saldo negativo também é permitido.</small></label>`}<div class="onboard-tip">◈ Já usava o Jarvis com PIN? Se houver dados antigos neste navegador, recupere-os em Ajustes → Sua conta. Para importar, deixe o saldo inicial vazio aqui.</div>`,
    `<p class="eyebrow">TUDO NO SEU RITMO</p><h1>Seu Jarvis.<br>Seu próximo passo.</h1><p>${draft.name?escape(draft.name)+', seu':'Seu'} foco inicial: ${goals[draft.goal].toLowerCase()}.</p><fieldset class="onboard-themes"><legend>Qual tema combina com você?</legend><label><input type="radio" name="theme" value="dark" ${draft.theme==='dark'?'checked':''}>◐ Escuro</label><label><input type="radio" name="theme" value="light" ${draft.theme==='light'?'checked':''}>☀ Claro</label></fieldset><div class="onboard-trial"><span>7 DIAS DE PLUS · 2 CRÉDITOS/DIA</span><h2>Conheça seu assistente.</h2><p>Controle financeiro completo e 2 créditos de IA por dia durante o teste.</p><small>Sem cartão. Sem cobrança automática. Depois, você escolhe se quer assinar.</small></div>`];
    app.innerHTML=`<main class="onboarding"><a class="onboard-brand" href="/">J <span>JARVIS</span></a><div class="onboard-shell"><div class="onboard-progress" aria-label="Etapa ${step+1} de 3">${[0,1,2].map(i=>`<i class="${i<=step?'active':''}"></i>`).join('')}<span>${step+1} / 3</span></div><form id="onboardForm">${bodies[step]}<div class="error" id="onboardError" role="alert"></div><div class="onboard-actions">${step?'<button type="button" class="secondary" id="onboardBack">Voltar</button>':'<span></span>'}<button class="primary" type="submit">${step===2?'Começar meus 7 dias grátis':'Continuar'} <span>→</span></button></div>${step<2?'<button type="button" class="onboard-skip" id="onboardSkip">Configurar esses detalhes depois</button>':''}</form></div><p class="onboard-foot">Poucos passos agora. Mais clareza todos os dias.</p></main>`;
    app.querySelector('#onboardBack')?.addEventListener('click',()=>{step--;draw();});
    app.querySelector('#onboardSkip')?.addEventListener('click',()=>{step=2;draw();});
    app.querySelectorAll('[name=theme]').forEach(input=>input.onchange=()=>{draft.theme=input.value;document.documentElement.dataset.theme=input.value;localStorage.setItem('jarvis-theme',input.value);document.dispatchEvent(new CustomEvent('jarvis-theme-change',{detail:input.value}));});
    app.querySelector('form').onsubmit=async event=>{
      event.preventDefault();if(busy)return;
      const form=new FormData(event.target);
      if(step===0){draft.name=String(form.get('name')||'').trim();draft.goal=form.get('goal')||'organize';}
      if(step===1&&!existing)draft.opening=String(form.get('opening')||'').trim();
      let opening=null;
      if(draft.opening){
        const value=draft.opening.replace(/\s/g,'').replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.');
        if(!/^-?\d+(\.\d{1,2})?$/.test(value)||!Number.isSafeInteger(Math.round(Number(value)*100))){app.querySelector('#onboardError').textContent='Informe um valor válido, como 1.250,50.';return;}
        opening=Math.round(Number(value)*100);
      }
      if(step<2){step++;draw();return;}
      busy=true;event.submitter.disabled=true;event.submitter.textContent='Preparando seu espaço…';
      try{
        const {error}=await supabase.rpc('complete_onboarding',{display_name:draft.name,primary_goal:draft.goal,opening_cents:existing?null:opening});
        if(error)throw Error('Não foi possível concluir. Sua configuração anterior foi preservada. Tente novamente.');
        await onComplete(await loadWorkspace());
      }catch(error){app.querySelector('#onboardError').textContent=error.message;event.submitter.disabled=false;event.submitter.textContent='Tentar novamente';}finally{busy=false;}
    };
    app.querySelector('h1')?.setAttribute('tabindex','-1');app.querySelector('h1')?.focus({preventScroll:true});window.scrollTo(0,0);
  }
  draw();
}
