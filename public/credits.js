import {supabase} from './cloud.js';
const number=n=>Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});
export async function creditBalance(){const {data,error}=await supabase.rpc('get_ai_credit_balance');if(error)throw Error('Não foi possível consultar seus créditos.');return data;}
export async function mountCreditSummary(element){
 if(!element)return;
 try{const b=await creditBalance();if(!element.isConnected)return;element.textContent=`${number(b.daily)} do dia + ${number(b.purchased)} extras`;element.onclick=openCredits;}
 catch{if(element.isConnected){element.textContent='Ver créditos da IA';element.onclick=openCredits;}}
}
export async function openCredits(){
 document.querySelector('#creditsDialog')?.remove();const dialog=document.createElement('dialog');dialog.id='creditsDialog';dialog.className='credits-dialog';
 dialog.innerHTML='<div class="credit-heading"><h2>Créditos da IA</h2><button class="secondary" aria-label="Fechar créditos">×</button></div><div id="creditBody" role="status">Consultando sua conta…</div>';
 dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
 async function draw(){
  const b=await creditBalance(),{data:packages=[]}=await supabase.from('credit_packages').select('credits,amount_cents,livemode').order('credits');if(!dialog.isConnected)return;
  const content=dialog.querySelector('#creditBody');content.innerHTML=`<p>Uma conversa com ações concluídas usa <b>1 crédito</b>. Uma consulta usa <b>0,5</b>. Lançamentos manuais são livres.</p><div class="credit-stats"><div><small>Disponível hoje</small><strong>${number(b.daily)}</strong><span>de ${number(b.allowance)} por dia${b.advanced?' + antecipação':''}</span></div><div><small>Créditos extras</small><strong>${number(b.purchased)}</strong><span>Não expiram</span></div></div><p class="credit-fine">A cota diária renova à meia-noite de Brasília e não acumula. Usamos primeiro os créditos do dia. Erros e ações canceladas não consomem créditos.</p>${!b.active?'<p class="notice">Seu plano não está ativo. Créditos comprados ficam guardados para quando você reativar o acesso.</p>':''}<section class="credit-advance"><h3>Precisa de mais hoje?</h3><p>${b.advanced?'Você já trouxe a cota de amanhã. Amanhã, ela ficará zerada.':b.owedToday?'A cota de hoje foi usada antecipadamente ontem. Uma nova antecipação fica disponível após a próxima renovação.':`Antecipe os ${number(b.allowance)} créditos de amanhã, sem custo. A cota de amanhã ficará zerada; você não poderá antecipar novamente nesse dia.`}</p><button class="secondary" id="advanceCredit" ${b.canAdvance?'':'disabled'}>Usar a cota de amanhã</button></section><section><h3>Créditos extras · R$ 1 cada</h3><p class="credit-fine">Compra avulsa, sem renovação automática. Uso com plano ou teste ativo.</p>${packages?.length?`${packages.some(p=>!p.livemode)?'<p class="credit-test">STRIPE EM TESTE · Nenhuma cobrança real. Use somente dados de teste.</p>':''}<div class="credit-packs">${packages.map(p=>`<button class="secondary" data-credit-pack="${p.credits}" ${b.active?'':'disabled'}><b>${p.credits} crédito${p.credits>1?'s':''}</b><span>R$ ${number(p.amount_cents/100)}</span></button>`).join('')}</div>`:'<p class="credit-fine">Compra de créditos em configuração.</p>'}</section><p class="error" id="creditError" role="alert"></p><button class="textbtn" id="refreshCredits">Atualizar saldo</button>`;
  content.querySelector('#advanceCredit').onclick=()=>{
   content.querySelector('.credit-advance').innerHTML=`<h3>Antecipar ${number(b.allowance)} créditos?</h3><p>Você poderá usá-los hoje. Amanhã sua cota diária será zero, sem uma nova antecipação naquele dia. Créditos extras continuam disponíveis.</p><div class="account-actions"><button class="secondary" id="cancelAdvance">Voltar</button><button class="primary" id="confirmAdvance">Confirmar antecipação</button></div>`;
   content.querySelector('#cancelAdvance').onclick=()=>draw().catch(showError);
   content.querySelector('#confirmAdvance').onclick=async e=>{e.target.disabled=true;try{const {error}=await supabase.rpc('advance_ai_day');if(error)throw Error(error.message);await draw();}catch(error){showError(error);e.target.disabled=false;}};
  };
  content.querySelector('#refreshCredits').onclick=()=>draw().catch(showError);
  content.querySelectorAll('[data-credit-pack]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{const {data,error}=await supabase.rpc('create_credit_order',{package_credits:Number(button.dataset.creditPack)});if(error)throw Error(error.message);const url=new URL(data.url);if(url.protocol!=='https:'||url.hostname!=='buy.stripe.com')throw Error('Destino de pagamento inválido.');location.assign(url.href);}catch(error){showError(error);button.disabled=false;}});
 }
 function showError(error){const box=dialog.querySelector('#creditError')||dialog.querySelector('#creditBody');if(box)box.textContent=error.message;}
 await draw().catch(showError);
}
