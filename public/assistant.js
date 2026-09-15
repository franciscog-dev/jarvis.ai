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

function executeActionUnsafe(next,action,api){
  const a=action.arguments||{};
  try{
    if(action.name==='create_transaction'){
      if(!['income','expense'].includes(a.type)||!a.title||!validDate(a.date)||cents(a.amount_reais)<=0)throw Error('dados do lançamento inválidos');
      const base={id:uid(),title:String(a.title).slice(0,100),amount:cents(a.amount_reais),type:a.type,category:String(a.category||'Outros').slice(0,40),date:a.date,done:Boolean(a.confirmed),note:String(a.note||'').slice(0,300),dateUnconfirmed:false};
      const kind=a.schedule||'once';
      if(kind==='once')next.transactions.push(base);
      else if(kind==='recurring'){
        const count=Math.min(120,Math.max(2,Number(a.count)||12)),group=uid(),end=api.addMonths(a.date,count-1);
        for(let i=0;i<count;i++)next.transactions.push({...base,id:uid(),date:api.addMonths(a.date,i),done:i===0&&base.done,recurrenceGroup:group,recurrenceNumber:i+1,recurrenceTotal:count,recurrenceEnd:end});
      }else if(kind==='installment'){
        if(a.type!=='expense')throw Error('parcelamento precisa ser uma despesa');
        const count=Math.min(120,Math.max(2,Number(a.count)||2)),group=uid(),end=api.addMonths(a.date,count-1),part=Math.floor(base.amount/count),rest=base.amount%count;
        for(let i=0;i<count;i++)next.transactions.push({...base,id:uid(),title:`${base.title} · ${i+1}/${count}`,amount:part+(i<rest?1:0),date:api.addMonths(a.date,i),done:i===0&&base.done,installmentGroup:group,installmentNumber:i+1,installmentTotal:count,installmentEnd:end,purchaseTotal:base.amount});
      }else throw Error('forma de lançamento desconhecida');
    }else if(action.name==='mark_transaction_status'){
      const item=next.transactions.find(x=>x.id===a.id);if(!item)throw Error('lançamento não encontrado');item.done=Boolean(a.confirmed);
    }else if(action.name==='update_transaction'){
      const item=next.transactions.find(x=>x.id===a.id);if(!item)throw Error('lançamento não encontrado');
      if(a.title!==undefined)item.title=String(a.title).slice(0,100);if(a.amount_reais!==undefined){if(cents(a.amount_reais)<=0)throw Error('valor inválido');item.amount=cents(a.amount_reais)}if(a.date!==undefined){if(!validDate(a.date))throw Error('data inválida');item.date=a.date}if(a.category!==undefined)item.category=String(a.category).slice(0,40);if(a.confirmed!==undefined)item.done=Boolean(a.confirmed);if(a.note!==undefined)item.note=String(a.note).slice(0,300);
    }else if(action.name==='delete_transaction'){
      const item=next.transactions.find(x=>x.id===a.id);if(!item)throw Error('lançamento não encontrado');const group=item.recurrenceGroup||item.installmentGroup;next.transactions=next.transactions.filter(x=>x.id!==a.id&&!(a.scope==='series'&&group&&(x.recurrenceGroup===group||x.installmentGroup===group)));
    }else if(action.name==='create_debt'){
      if(!a.title||cents(a.amount_reais)<=0)throw Error('dados da dívida inválidos');
      next.debts.push({id:uid(),title:String(a.title).slice(0,100),amount:cents(a.amount_reais),owner:['mine','wife','shared','other'].includes(a.owner)?a.owner:'mine',urgency:['low','medium','urgent'].includes(a.urgency)?a.urgency:'medium',category:String(a.category||'Dívidas').slice(0,40),dueDate:validDate(a.due_date)?a.due_date:'',done:false,note:String(a.note||'').slice(0,300)});
    }else if(action.name==='mark_debt_status'){
      const item=next.debts.find(x=>x.id===a.id);if(!item)throw Error('dívida não encontrada');item.done=Boolean(a.paid);
    }else if(action.name==='update_debt'){
      const item=next.debts.find(x=>x.id===a.id);if(!item)throw Error('dívida não encontrada');if(a.title!==undefined)item.title=String(a.title).slice(0,100);if(a.amount_reais!==undefined){if(cents(a.amount_reais)<=0)throw Error('valor inválido');item.amount=cents(a.amount_reais)}if(a.owner!==undefined)item.owner=a.owner;if(a.urgency!==undefined)item.urgency=a.urgency;if(a.category!==undefined)item.category=String(a.category).slice(0,40);if(a.due_date!==undefined)item.dueDate=validDate(a.due_date)?a.due_date:'';if(a.note!==undefined)item.note=String(a.note).slice(0,300);
    }else if(action.name==='delete_debt'){
      if(!next.debts.some(x=>x.id===a.id))throw Error('dívida não encontrada');next.debts=next.debts.filter(x=>x.id!==a.id);
    }else if(action.name==='create_reminder'){
      if(!a.title||!validDate(a.date)||a.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time))throw Error('data ou horário inválido');
      next.reminders.push({id:uid(),title:String(a.title).slice(0,120),date:a.date,time:a.time||'',note:String(a.note||'').slice(0,300),done:false,createdAt:new Date().toISOString()});
    }else if(action.name==='complete_reminder'){
      const item=next.reminders.find(x=>x.id===a.id);if(!item)throw Error('lembrete não encontrado');item.done=true;
    }else if(action.name==='delete_reminder'){
      if(!next.reminders.some(x=>x.id===a.id))throw Error('lembrete não encontrado');next.reminders=next.reminders.filter(x=>x.id!==a.id);
    }else if(action.name==='update_daily_shake'){
      if(cents(a.amount_reais)<=0||!validDate(a.start_date))throw Error('configuração inválida');
      next.settings.dailyShake={enabled:a.enabled!==false,amount:cents(a.amount_reais),startDate:a.start_date,endDate:validDate(a.end_date)?a.end_date:'',holidays:Array.isArray(a.excluded_dates)?a.excluded_dates.filter(validDate):[]};
    }else if(action.name==='set_budget'){
      if(!/^\d{4}-\d{2}$/.test(a.month)||!a.category||cents(a.amount_reais)<0)throw Error('limite inválido');
      (next.budgets[a.month]??={})[a.category]=cents(a.amount_reais);
    }else if(action.name==='set_opening_balance'){
      if(!Number.isFinite(Number(a.amount_reais)))throw Error('saldo inválido');next.opening=cents(a.amount_reais);
    }else throw Error('ação não reconhecida');
    return {ok:true};
  }catch(error){return {ok:false,error:error.message};}
}

function executeAction(next,action,api){
  const draft=structuredClone(next);
  try{
    const a=action.arguments||{};
    if(a.count!==undefined&&(!Number.isInteger(a.count)||a.count<2||a.count>120))throw Error('Escolha entre 2 e 120 parcelas ou meses.');
    if(a.owner!==undefined&&!['mine','wife','shared','other'].includes(a.owner))throw Error('Responsável inválido.');
    if(a.urgency!==undefined&&!['low','medium','urgent'].includes(a.urgency))throw Error('Prioridade inválida.');
    if(a.date!==undefined&&!validDate(a.date))throw Error('Data inválida.');
    if(a.due_date&&!validDate(a.due_date))throw Error('Vencimento inválido.');
    if(a.end_date&&(!validDate(a.end_date)||a.end_date<a.start_date))throw Error('Data final inválida.');
    if(a.excluded_dates&&a.excluded_dates.some(d=>!validDate(d)))throw Error('Data excluída inválida.');
    if(a.month!==undefined&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(a.month))throw Error('Mês inválido.');
    for(const name of ['confirmed','paid','enabled'])if(a[name]!==undefined&&typeof a[name]!=='boolean')throw Error('Situação inválida.');
    if(a.title!==undefined&&(typeof a.title!=='string'||!a.title.trim()))throw Error('Informe uma descrição.');
    if(a.schedule==='installment'&&cents(a.amount_reais)<(a.count||2))throw Error('Cada parcela precisa ter ao menos um centavo.');
    const result=executeActionUnsafe(draft,action,api);
    if(result.ok)Object.assign(next,draft);
    return result;
  }catch(error){return {ok:false,error:error.message};}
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
    next=structuredClone(api.getData());
    const results=(payload.actions||[]).map(action=>({action,result:action.name.startsWith('delete_')&&!window.confirm('Jarvis solicita uma exclusão'+(action.arguments?.scope==='series'?' de toda a série':'')+'. Confirmar?')?{ok:false,error:'Exclusão cancelada por você.'}:executeAction(next,action,api)}));
    let reply=payload.text||'';
    if(results.length){
      reply=completionReply(results,api,next.chat.length);
    }
    if(!reply)reply='Entendi, mas preciso de mais detalhes para concluir com segurança.';
    next.chat.push({id:uid(),role:'assistant',text:reply,at:new Date().toISOString()});
    await api.persist(next);
  }catch(error){
    if(requestGeneration!==generation||!api.getData()||error.name==='AbortError')return;
    next=structuredClone(api.getData());
    next.chat.push({id:uid(),role:'assistant',text:`Não consegui concluir agora: ${error.message} Tente novamente em instantes.`,at:new Date().toISOString()});
    await api.persist(next);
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
