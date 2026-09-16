import {validatePlan} from './financial-plan.js';
import {validDate} from './validation.js';
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const identifier=x=>typeof x==='string'&&/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(x);
const amount=x=>Number.isSafeInteger(x)&&x>0;
const string=x=>typeof x==='string'&&x.length<=12000;
export function validateWorkspace(data){
  const invalid=()=>{throw Error('Os dados têm um formato inválido. A cópia anterior foi preservada.');};
  if(!object(data)||!Number.isSafeInteger(data.opening)||!object(data.budgets)||!object(data.settings))invalid();
  for(const key of ['transactions','debts','reminders','chat'])if(!Array.isArray(data[key]))invalid();
  for(const key of ['transactions','debts','reminders']){
    const ids=new Set();
    for(const item of data[key]){
      if(!object(item)||!identifier(item.id)||ids.has(item.id)||!string(item.title)||typeof item.done!=='boolean')invalid();
      ids.add(item.id);
    }
  }
  for(const t of data.transactions){
    if(!amount(t.amount)||!['income','expense'].includes(t.type)||!string(t.category)||(!validDate(t.date)&&!(t.dateUnconfirmed&&t.date==='')))invalid();
    for(const key of ['installmentGroup','recurrenceGroup'])if(t[key]!==undefined&&!identifier(t[key]))invalid();
    for(const key of ['installmentNumber','installmentTotal','recurrenceNumber','recurrenceTotal'])if(t[key]!==undefined&&(!Number.isInteger(t[key])||t[key]<1||t[key]>120))invalid();
    for(const key of ['installmentEnd','recurrenceEnd'])if(t[key]!==undefined&&!validDate(t[key]))invalid();
  }
  for(const d of data.debts)if(!amount(d.amount)||!['mine','wife','shared','other'].includes(d.owner)||!['low','medium','urgent'].includes(d.urgency)||(d.dueDate&&!validDate(d.dueDate)))invalid();
  for(const r of data.reminders)if(!validDate(r.date)||(r.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)))invalid();
  for(const c of data.chat)if(!object(c)||!['user','assistant'].includes(c.role)||!string(c.text))invalid();
  for(const [month,limits] of Object.entries(data.budgets)){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!object(limits))invalid();
    for(const [name,value] of Object.entries(limits))if(!string(name)||!Number.isSafeInteger(value)||value<0)invalid();
  }
  if(data.settings.financialPlan)validatePlan(data.settings.financialPlan);
  const shake=data.settings.dailyShake;
  if(!object(shake)||!amount(shake.amount)||!validDate(shake.startDate)||(shake.endDate&&!validDate(shake.endDate))||!Array.isArray(shake.holidays)||shake.holidays.some(d=>!validDate(d)))invalid();
  return data;
}
