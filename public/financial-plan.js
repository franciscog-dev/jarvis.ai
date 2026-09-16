// Budget proposals are estimates, never transactions or available account balances.
export const planGroups={needs:'Essenciais',wants:'Estilo de vida',future:'Reserva e objetivos'};
export const planCategories=['Moradia','Alimentação','Transporte','Saúde','Educação','Lazer','Assinaturas','Dívidas','Outros'];
export function cents(value){
 const text=String(value??'').trim();if(!text)return null;
 const normalized=text.replace(/\s/g,'').replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.');
 if(!/^\d+(\.\d{1,2})?$/.test(normalized))throw Error('Use um valor como 1.250,50, sem sinal negativo.');
 const result=Math.round(Number(normalized)*100);if(!Number.isSafeInteger(result)||result>100000000000)throw Error('Valor fora do limite permitido.');return result;
}
export function validatePlan(p){
 const amount=x=>x===null||(Number.isSafeInteger(x)&&x>=0&&x<=100000000000);
 if(!p||p.version!==1||!amount(p.income)||!amount(p.variable)||!amount(p.annual)||!amount(p.debtMonthly)||!amount(p.reserve)||!['fixed','variable','mixed','none'].includes(p.incomeKind)||!['personal','household'].includes(p.scope)||!['yes','no','unknown'].includes(p.overdue)||!['organize','debt','forecast'].includes(p.goal)||typeof p.timing!=='string'||p.timing.length>100||!Array.isArray(p.fixed)||p.fixed.length>20)throw Error('Revise os dados do planejamento.');
 for(const f of p.fixed)if(typeof f.title!=='string'||!f.title.trim()||f.title.length>80||!planCategories.includes(f.category)||!amount(f.amount)||!f.amount||typeof f.essential!=='boolean'||(f.day!==null&&(!Number.isInteger(f.day)||f.day<1||f.day>31)))throw Error('Confira o nome, valor e vencimento das contas fixas.');
 const v=Object.values(p.percentages||{});if(v.length!==3||!Object.keys(planGroups).every(k=>Number.isInteger(p.percentages[k])&&p.percentages[k]>=0&&p.percentages[k]<=100)||v.reduce((a,b)=>a+b,0)!==100)throw Error('As três porcentagens precisam somar 100%.');
 return p;
}
export function commitments(p){
 const needs=p.fixed.filter(x=>x.essential).reduce((n,x)=>n+x.amount,0)+(p.variable||0)+Math.ceil((p.annual||0)/12)+(p.debtMonthly||0);
 const wants=p.fixed.filter(x=>!x.essential).reduce((n,x)=>n+x.amount,0);
 return {needs,wants,total:needs+wants};
}
export function suggestPercentages(p){
 if(!p.income)return {needs:50,wants:30,future:20};
 const c=commitments(p),needs=Math.min(100,Math.max(50,Math.ceil(c.needs/p.income*100)));
 const minimumWants=Math.min(100-needs,Math.ceil(c.wants/p.income*100));
 const future=Math.min(20,100-needs-minimumWants);
 return {needs,wants:100-needs-future,future};
}
export function allocation(p){
 const income=p.income||0,needs=Math.floor(income*p.percentages.needs/100),wants=Math.floor(income*p.percentages.wants/100);
 return {needs,wants,future:income-needs-wants};
}
export function planWarnings(p){
 const warnings=[],c=commitments(p),a=allocation(p);
 if(!p.income)warnings.push('Sem renda definida, as porcentagens são apenas referência. Nenhum valor disponível foi presumido.');
 else{
 if(c.total>p.income)warnings.push('Os compromissos informados superam a renda em '+format(c.total-p.income)+'. Primeiro precisamos fechar essa diferença; as porcentagens não resolvem o déficit.');
 if(c.needs>a.needs)warnings.push('Os essenciais informados ultrapassam o limite em '+format(c.needs-a.needs)+'. Revise o percentual ou os compromissos.');
 if(c.wants>a.wants)warnings.push('As despesas fixas de estilo de vida ultrapassam o limite sugerido.');
 }
 if([p.income,p.variable,p.annual,p.debtMonthly,p.reserve].some(x=>x===null))warnings.push('Há informações ainda não definidas. O plano é provisório e pode mudar quando você completá-las.');
 if(p.incomeKind==='variable'||p.incomeKind==='mixed')warnings.push('A renda é uma estimativa conservadora. Reveja o plano quando os recebimentos variarem.');
 if(p.overdue==='yes')warnings.push('Existem dívidas em atraso. Confira juros, valores e vencimentos na aba Dívidas antes de decidir pagamentos extras.');
 return warnings;
}
export const format=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
export function defaultPlan(){return {version:1,income:null,incomeKind:'fixed',timing:'',scope:'personal',fixed:[],variable:null,annual:null,debtMonthly:null,overdue:'unknown',reserve:null,goal:'organize',percentages:{needs:50,wants:30,future:20}};}
export function spendingGroups(rows){const result={needs:0,wants:0,unclassified:0};for(const t of rows.filter(t=>t.type==='expense')){const group=['Lazer','Assinaturas'].includes(t.category)?'wants':['Moradia','Alimentação','Transporte','Saúde','Educação','Dívidas'].includes(t.category)?'needs':'unclassified';result[group]+=t.amount;}return result;}
