export function addMonths(date,n){
  const [y,m,d]=date.split('-').map(Number),target=new Date(Date.UTC(y,m-1+n,1));
  const day=Math.min(d,new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate());
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth()+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
export function financialContext(data){
  return {
    today:new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),
    opening_balance:data.opening/100,
    transactions:data.transactions.slice(-120).map(t=>({id:t.id,title:t.title,value:t.amount/100,type:t.type,date:t.date,status:t.done?'confirmed':'pending',category:t.category})),
    debts:data.debts.slice(-80).map(d=>({id:d.id,title:d.title,value:d.amount/100,owner:d.owner,urgency:d.urgency,due_date:d.dueDate||null,status:d.done?'paid':'open'})),
    reminders:data.reminders.slice(-80).map(r=>({id:r.id,title:r.title,date:r.date,time:r.time||null,status:r.done?'done':'open'})),
    planning_estimates_in_cents:data.settings.financialPlan||null,
    budgets:data.budgets,daily_shake:{...data.settings.dailyShake,amount:data.settings.dailyShake.amount/100}
  };
}
export function requiresConfirmation(actions){return actions.some(a=>a.name.startsWith('delete_')||Number(a.arguments?.amount_reais)>10000||Number(a.arguments?.count)>12)||actions.length>3;}
