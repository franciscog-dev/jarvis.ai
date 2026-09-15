import {validDate,cents} from './validation.js';
const uid=()=>crypto.randomUUID();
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

export function executeAction(next,action,api){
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

