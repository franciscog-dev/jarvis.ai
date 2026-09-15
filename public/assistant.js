import {executeAction} from './actions.js';
import {validDate, cents} from './validation.js';
let panelOpen=false;
let panelTab='chat';
let waiting=false;
const notified=new Set();
let activeRequest=null;
let generation=0;
let reminderTimer=null;
export function resetJarvisAssistant(){
  generation++;
  activeRequest?.abort();activeRequest=null;
  clearInterval(reminderTimer);reminderTimer=null;
  waiting=false;panelOpen=false;notified.clear();
  document.querySelector('.jarvis-layer')?.remove();
}

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':'&quot;',"'":"&#39;"}[char]));
const uid=()=>crypto.randomUUID();
const formatStamp=stamp=>new Date(stamp).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
const reminderWhen=r=>new Date(`${r.date}T${r.time||'09:00'}:00`);

function compactContext(data,api){
  const slimTransaction=t=>({id:t.id,title:t.title,value:t.amount/100,type:t.type,date:t.date,status:t.done?'confirmed':'pending',category:t.category});
  const slimDebt=d=>({id:d.id,title:d.title,value:d.amount/100,owner:d.owner,urgency:d.urgency,due_date:d.dueDate||null,status:d.done?'paid':'open'});
  const slimReminder=r=>({id:r.id,title:r.title,date:r.date,time:r.time||null,status:r.done?'done':'open'});
  return {
    today:api.today(),
    opening_balance:data.opening/100,
    transactions:data.transactions.slice(-120).map(slimTransaction),
    debts:data.debts.slice(-80).map(slimDebt),
    reminders:data.reminders.slice(-80).map(slimReminder),
    budgets:data.budgets,
    daily_shake:{...data.settings.dailyShake,amount:data.settings.dailyShake.amount/100}
  };
}

function actionLabel(action,result,api){
  const a=action.arguments||{};
  if(!result.ok)return `Não consegui executar ${action.name}: ${result.error}`;
  if(action.name==='create_transaction')return `${a.type==='income'?'Receita':'Despesa'} “${a.title}” lançada por ${api.money(cents(a.amount_reais))}.`;
  if(action.name==='create_debt')return `Dívida “${a.title}” cadastrada por ${api.money(cents(a.amount_reais))}.`;
  if(action.name==='create_reminder')return `Lembrete “${a.title}” marcado para ${new Date(a.date+'T12:00:00').toLocaleDateString('pt-BR')}${a.time?' às '+a.time:''}.`;
  if(action.name==='update_daily_shake')return `Diária Shake configurada em ${api.money(cents(a.amount_reais))}, de segunda a sábado.`;
  if(action.name==='set_budget')return `Limite de ${a.category} definido em ${api.money(cents(a.amount_reais))}.`;
  if(action.name==='set_opening_balance')return `Saldo inicial atualizado para ${api.money(cents(a.amount_reais))}.`;
  if(action.name.startsWith('update_'))return 'Dados atualizados.';
  if(action.name.startsWith('delete_'))return 'Item excluído como você pediu.';
  if(action.name.startsWith('mark_')||action.name==='complete_reminder')return 'Status atualizado.';
  return 'Ação concluída.';
}

const COMPLETION_ASIDES=[
  'Os números continuam sem opinião, uma qualidade bastante útil.',
  'Organização concluída. O caos financeiro perdeu mais uma pequena batalha.',
  'Tudo em ordem — uma ocorrência rara o bastante para ser apreciada.'
];

function completionReply(results,api,messageCount){
  const successful=results.filter(item=>item.result.ok);
  const failed=results.filter(item=>!item.result.ok);
  let reply=successful.length?`Concluído. ${successful.map(item=>actionLabel(item.action,item.result,api)).join(' ')}`:'Não concluí a alteração.';
  if(failed.length)reply+=` ${failed.map(item=>actionLabel(item.action,item.result,api)).join(' ')}`;
  if(successful.length&&failed.length===0&&messageCount%4===0){
    reply+=` ${COMPLETION_ASIDES[messageCount%COMPLETION_ASIDES.length]}`;
  }
  return reply;
}

function dueReminders(data,api){
  const now=new Date();
  for(const reminder of data.reminders.filter(r=>!r.done&&reminderWhen(r)<=now)){
    if(notified.has(reminder.id))continue;
    notified.add(reminder.id);
    api.toast(`Lembrete: ${reminder.title}`);
    if('Notification' in window&&Notification.permission==='granted')new Notification('Jarvis · Lembrete',{body:reminder.title});
  }
}

function renderMessages(data){
  if(!data.chat.length)return `<div class="jarvis-welcome"><div class="reactor-mini">J</div><h3>À disposição.</h3><p>Consultoria racional, ceticismo saudável e ações em linguagem normal. Posso lançar movimentações, parcelas, dívidas, limites, a Diária Shake e lembretes.</p><button class="chat-suggestion">Lance R$ 60 da Diária Shake de hoje como recebido</button><button class="chat-suggestion">Lembre-me de pagar a internet amanhã às 09:00</button></div>`;
  return data.chat.map(m=>`<div class="chat-row ${m.role}"><div class="chat-bubble">${esc(m.text).replace(/\n/g,'<br>')}<small>${formatStamp(m.at)}</small></div></div>`).join('')+(waiting?'<div class="chat-row assistant"><div class="chat-bubble typing"><i></i><i></i><i></i></div></div>':'');
}

function renderReminderList(data){
  const list=[...data.reminders].sort((a,b)=>(a.done-b.done)||(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
  return `<div class="reminder-compose"><form id="quickReminder"><div class="two"><label>Data<input name="date" type="date" required></label><label>Hora<input name="time" type="time"></label></div><label>Lembrete<input name="title" maxlength="120" placeholder="Ex.: pagar internet" required></label><button class="primary">Criar lembrete</button></form></div><div class="reminder-list">${list.length?list.map(r=>`<article class="reminder-item ${r.done?'is-done':''}"><button data-reminder-check="${r.id}" aria-label="${r.done?'Concluído':'Marcar como concluído'}">${r.done?'✓':'○'}</button><div><strong>${esc(r.title)}</strong><small>${new Date(r.date+'T12:00:00').toLocaleDateString('pt-BR')}${r.time?' · '+r.time:''}</small></div><button data-reminder-delete="${r.id}" aria-label="Excluir">×</button></article>`).join(''):'<p class="jarvis-empty">Nenhum lembrete por enquanto.</p>'}</div>`;
}

async function sendMessage(text,api){
  const clean=text.trim();if(!clean||waiting)return;
  const requestGeneration=generation;
  waiting=true;
  activeRequest=new AbortController();
  const signal=activeRequest.signal;
  let next=structuredClone(api.getData());
  if(!next){waiting=false;return;}
  next.chat.push({id:uid(),role:'user',text:clean,at:new Date().toISOString()});
  try{
    await api.persist(next);api.render();
    const current=api.getData();
    const response=await fetch('/api/chat',{method:'POST',signal,headers:{'content-type':'application/json',...(api.authHeaders?await api.authHeaders():{})},body:JSON.stringify({message:clean,history:current.chat.slice(-12).map(({role,text})=>({role,text})),context:compactContext(current,api)})});
    const payload=await response.json().catch(()=>({error:'O serviço de IA está indisponível agora.'}));
    if(!response.ok)throw Error(payload.error||'O serviço de IA não respondeu.');
    if(requestGeneration!==generation||!api.getData())return;
    if(payload.approval){
      const labels={create_transaction:'Criar lançamento',update_transaction:'Editar lançamento',delete_transaction:'Excluir lançamento',mark_transaction_status:'Alterar situação do lançamento',create_debt:'Criar dívida',update_debt:'Editar dívida',delete_debt:'Excluir dívida',mark_debt_status:'Alterar situação da dívida',create_reminder:'Criar lembrete',delete_reminder:'Excluir lembrete',complete_reminder:'Concluir lembrete',update_daily_shake:'Configurar Diária Shake',set_budget:'Alterar limite',set_opening_balance:'Alterar saldo inicial'};
      const descriptions=(payload.actions||[]).map(a=>`${labels[a.name]||'Alterar dados'}${a.arguments?.title?' · '+a.arguments.title:''}${a.arguments?.amount_reais!==undefined?' · '+api.money(Math.round(a.arguments.amount_reais*100)):''}${a.arguments?.count?' · '+a.arguments.count+' meses/parcelas':''}${a.arguments?.scope==='series'?' · toda a série':''}`).join('\n');
      const confirmed=!payload.requiresConfirmation||window.confirm('Confirmar estas alterações?\n'+descriptions);
      if(!confirmed){api.toast('Alterações canceladas.');return;}
      const result=await fetch('/api/execute',{method:'POST',signal,headers:{'content-type':'application/json',...await api.authHeaders()},body:JSON.stringify({approval:payload.approval,confirmed})});
      const completed=await result.json();if(!result.ok)throw Error(completed.error||'A operação não foi concluída.');
      if(requestGeneration!==generation)return;
      await api.reloadCloud();
    }else throw Error('O servidor não retornou um plano válido. Atualize a página.');
  }catch(error){
    if(requestGeneration!==generation||!api.getData()||error.name==='AbortError')return;
    next=structuredClone(api.getData());
    next.chat.push({id:uid(),role:'assistant',text:`Não consegui concluir agora: ${error.message} Atualize os dados antes de repetir o pedido, para conferir se alguma alteração já foi salva.`,at:new Date().toISOString()});
    try{await api.persist(next)}catch{api.toast(error.message)}
  }finally{if(requestGeneration===generation){waiting=false;activeRequest=null;api.render();}}
}

export function mountJarvisAssistant(api){
  document.querySelector('.jarvis-layer')?.remove();
  const data=api.getData();
  if(!data)return;
  clearInterval(reminderTimer);
  reminderTimer=setInterval(()=>{const current=api.getData();if(current)dueReminders(current,api)},15000);
  const openCount=data.reminders.filter(r=>!r.done).length;
  const layer=document.createElement('div');layer.className='jarvis-layer';
  layer.innerHTML=`<button class="jarvis-orb" aria-label="Conversar com Jarvis" aria-expanded="${panelOpen}"><span class="orb-rings"></span><span class="orb-core">J</span>${openCount?`<b>${openCount}</b>`:''}</button><section class="jarvis-panel ${panelOpen?'is-open':''}" aria-label="Assistente Jarvis"><header><div class="jarvis-status"><span class="reactor-mini">J</span><div><strong>Jarvis</strong><small>Seu assistente financeiro</small></div></div><button class="jarvis-close" aria-label="Fechar">×</button></header><nav class="jarvis-tabs"><button data-jarvis-tab="chat" class="${panelTab==='chat'?'active':''}">Conversa</button><button data-jarvis-tab="reminders" class="${panelTab==='reminders'?'active':''}">Lembretes ${openCount?`<span>${openCount}</span>`:''}</button></nav><div class="jarvis-body">${panelTab==='chat'?`<div class="chat-messages">${renderMessages(data)}</div>`:renderReminderList(data)}</div>${panelTab==='chat'?`<form class="chat-input"><textarea rows="1" maxlength="2000" placeholder="Mensagem para o Jarvis" aria-label="Mensagem" ${waiting?'disabled':''}></textarea><button aria-label="Enviar" ${waiting?'disabled':''}>➤</button></form>`:''}<p class="ai-note">A IA pode errar. Confira valores importantes. Dados enviados são limitados ao necessário para responder.</p></section>`;
  document.body.appendChild(layer);
  layer.querySelector('.jarvis-orb').onclick=()=>{panelOpen=!panelOpen;mountJarvisAssistant(api)};
  layer.querySelector('.jarvis-close').onclick=()=>{panelOpen=false;mountJarvisAssistant(api)};
  layer.querySelectorAll('[data-jarvis-tab]').forEach(button=>button.onclick=()=>{panelTab=button.dataset.jarvisTab;mountJarvisAssistant(api)});
  layer.querySelectorAll('.chat-suggestion').forEach(button=>button.onclick=()=>sendMessage(button.textContent,api));
  const form=layer.querySelector('.chat-input');
  if(form){const input=form.querySelector('textarea');form.onsubmit=e=>{e.preventDefault();sendMessage(input.value,api)};input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();form.requestSubmit()}};const messages=layer.querySelector('.chat-messages');messages.scrollTop=messages.scrollHeight;}
  const quick=layer.querySelector('#quickReminder');if(quick){quick.querySelector('[name=date]').value=api.today();quick.onsubmit=async e=>{e.preventDefault();const f=new FormData(quick),next=structuredClone(api.getData()),result=executeAction(next,{name:'create_reminder',arguments:{title:f.get('title'),date:f.get('date'),time:f.get('time')}},api);if(result.ok){await api.persist(next);api.toast('Lembrete criado.');mountJarvisAssistant(api)}}}
  layer.querySelectorAll('[data-reminder-check]').forEach(button=>button.onclick=async()=>{const next=structuredClone(api.getData()),item=next.reminders.find(r=>r.id===button.dataset.reminderCheck);if(item){item.done=!item.done;await api.persist(next);mountJarvisAssistant(api)}});
  layer.querySelectorAll('[data-reminder-delete]').forEach(button=>button.onclick=async()=>{const next=structuredClone(api.getData());next.reminders=next.reminders.filter(r=>r.id!==button.dataset.reminderDelete);await api.persist(next);mountJarvisAssistant(api)});
  dueReminders(data,api);
}

export {executeAction as __executeAction};
