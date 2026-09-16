import {billing} from './billing.js';
import {executeAction} from '../public/actions.js';
import {validateWorkspace} from '../public/workspace-validation.js';
import {signPlan,verifyPlan} from './approvals.js';
import {addMonths,financialContext,requiresConfirmation} from './finance.js';
import {buildJarvisInstructions} from './prompt.js';

const TOOLS=[
  {type:'function',name:'create_transaction',description:'Cria uma receita, despesa, recorrência mensal ou compra parcelada.',parameters:{type:'object',additionalProperties:false,properties:{type:{type:'string',enum:['income','expense']},title:{type:'string'},amount_reais:{type:'number'},date:{type:'string',description:'AAAA-MM-DD'},category:{type:'string'},confirmed:{type:'boolean'},note:{type:'string'},schedule:{type:'string',enum:['once','recurring','installment']},count:{type:'integer',minimum:1,maximum:120}},required:['type','title','amount_reais','date','category','confirmed','schedule']}},
  {type:'function',name:'mark_transaction_status',description:'Marca lançamento existente como confirmado ou pendente usando seu id.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'},confirmed:{type:'boolean'}},required:['id','confirmed']}},
  {type:'function',name:'update_transaction',description:'Edita campos de um lançamento existente usando seu id.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'},title:{type:'string'},amount_reais:{type:'number'},date:{type:'string'},category:{type:'string'},confirmed:{type:'boolean'},note:{type:'string'}},required:['id']}},
  {type:'function',name:'delete_transaction',description:'Exclui lançamento. Use somente quando o usuário pedir explicitamente. scope series exclui toda a recorrência ou parcelamento.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'},scope:{type:'string',enum:['single','series']}},required:['id','scope']}},
  {type:'function',name:'create_debt',description:'Cadastra uma dívida.',parameters:{type:'object',additionalProperties:false,properties:{title:{type:'string'},amount_reais:{type:'number'},owner:{type:'string',enum:['mine','wife','shared','other']},urgency:{type:'string',enum:['low','medium','urgent']},category:{type:'string'},due_date:{type:'string',description:'AAAA-MM-DD, ou vazio'},note:{type:'string'}},required:['title','amount_reais','owner','urgency','category']}},
  {type:'function',name:'mark_debt_status',description:'Marca dívida existente como quitada ou em aberto usando seu id.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'},paid:{type:'boolean'}},required:['id','paid']}},
  {type:'function',name:'update_debt',description:'Edita campos de uma dívida existente usando seu id.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'},title:{type:'string'},amount_reais:{type:'number'},owner:{type:'string',enum:['mine','wife','shared','other']},urgency:{type:'string',enum:['low','medium','urgent']},category:{type:'string'},due_date:{type:'string'},note:{type:'string'}},required:['id']}},
  {type:'function',name:'delete_debt',description:'Exclui uma dívida. Use somente quando o usuário pedir explicitamente.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'}},required:['id']}},
  {type:'function',name:'create_reminder',description:'Cria um lembrete dentro do Jarvis para qualquer data e horário.',parameters:{type:'object',additionalProperties:false,properties:{title:{type:'string'},date:{type:'string',description:'AAAA-MM-DD'},time:{type:'string',description:'HH:MM ou vazio'},note:{type:'string'}},required:['title','date']}},
  {type:'function',name:'complete_reminder',description:'Marca um lembrete existente como concluído usando seu id.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'}},required:['id']}},
  {type:'function',name:'delete_reminder',description:'Exclui um lembrete. Use somente quando o usuário pedir explicitamente.',parameters:{type:'object',additionalProperties:false,properties:{id:{type:'string'}},required:['id']}},
  {type:'function',name:'update_daily_shake',description:'Configura a previsão da Diária Shake. O padrão solicitado é R$60 de segunda a sábado, exceto datas excluídas.',parameters:{type:'object',additionalProperties:false,properties:{amount_reais:{type:'number'},start_date:{type:'string'},end_date:{type:'string'},excluded_dates:{type:'array',items:{type:'string'}},enabled:{type:'boolean'}},required:['amount_reais','start_date','enabled']}},
  {type:'function',name:'set_budget',description:'Define limite mensal para uma categoria.',parameters:{type:'object',additionalProperties:false,properties:{month:{type:'string',description:'AAAA-MM'},category:{type:'string'},amount_reais:{type:'number'}},required:['month','category','amount_reais']}},
  {type:'function',name:'set_opening_balance',description:'Define o saldo inicial geral.',parameters:{type:'object',additionalProperties:false,properties:{amount_reais:{type:'number'}},required:['amount_reais']}}
];

const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});

function outputText(response){
  if(typeof response.output_text==='string'&&response.output_text.trim())return response.output_text.trim();
  return (response.output||[]).flatMap(item=>item.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n').trim();
}

const dbUrl='https://slpsmklvdvibbtqbedxm.supabase.co';
const publicKey='sb_publishable_IAZEALct2itx9tvNvunYwQ_nbm62L6p';
async function authenticate(request){
  const authorization=request.headers.get('authorization');
  if(!authorization?.startsWith('Bearer '))return null;
  const response=await fetch(dbUrl+'/auth/v1/user',{headers:{authorization,apikey:publicKey}});
  if(!response.ok)return null;
  const user=await response.json();return user.id&&user.email_confirmed_at?{user,authorization}:null;
}
async function rpc(auth,name,args={}){
  const response=await fetch(dbUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{authorization:auth.authorization,apikey:publicKey,'content-type':'application/json'},body:JSON.stringify(args)});
  const result=await response.json();
  if(!response.ok){const error=Error(result.code==='40001'?'Seus dados mudaram. Atualize e envie o pedido novamente.':'Não foi possível salvar a operação. Tente novamente.');error.code=result.code;throw error;}
  return result;
}
async function chat(request,env,auth){
  if(!env.OPENAI_API_KEY)return json({error:'A chave da IA ainda não está configurada no servidor.'},503);
  const length=Number(request.headers.get('content-length')||0);if(length>180000)return json({error:'Mensagem muito grande.'},413);
  let body;try{const raw=await request.text();if(raw.length>180000)return json({error:'Mensagem muito grande.'},413);body=JSON.parse(raw)}catch{return json({error:'Pedido inválido.'},400)}
  const message=String(body.message||'').trim();if(!message||message.length>2000)return json({error:'Escreva uma mensagem de até 2.000 caracteres.'},400);

  const [workspace]=await rpc(auth,'open_personal_workspace');
  if(!workspace)return json({error:'Seu espaço não está disponível.'},409);
  validateWorkspace(workspace.payload);
  const history=workspace.payload.chat.slice(-12).map(x=>({role:x.role,content:x.text.slice(0,2000)}));
  const context=financialContext(workspace.payload);
  const instructions=buildJarvisInstructions(context);
  const input=[{role:'developer',content:instructions},...history.slice(0,-1),{role:'user',content:message}];
  const id=crypto.randomUUID(),requestSecret=crypto.randomUUID()+crypto.randomUUID();
  const reserved=await rpc(auth,'reserve_ai_credit',{request_id:id,request_secret:requestSecret});
  if(!reserved)return json({error:'Seus créditos acabaram ou o plano não está ativo. Confira Créditos da IA para antecipar amanhã ou comprar extras.'},429);
  try{
    const upstream=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{authorization:`Bearer ${env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:env.OPENAI_MODEL||'gpt-5.4-mini',input,tools:TOOLS,tool_choice:'auto',parallel_tool_calls:true,max_output_tokens:1000,store:false})});
    const response=await upstream.json().catch(()=>({}));
    if(!upstream.ok)throw Error('O serviço de IA não conseguiu responder. Nenhum crédito foi consumido.');
    const actions=(response.output||[]).filter(item=>item.type==='function_call').map(item=>({name:item.name,arguments:JSON.parse(item.arguments||'{}')}));
    if(actions.length>20)throw Error('Divida este pedido em partes menores. Nenhum crédito foi consumido.');
    const costUnits=actions.length?2:1;
    if(costUnits>reserved)throw Error('Esta conversa precisa de 1 crédito. Você ainda pode fazer uma consulta por 0,5 crédito ou adicionar créditos.');
    const plan={id,userId:auth.user.id,revision:workspace.revision,expires:Date.now()+9*60000,actions,text:outputText(response),requestSecret,costUnits};
    if(!actions.length&&!plan.text)throw Error('A IA não retornou uma resposta. Nenhum crédito foi consumido.');
    return json({text:'',actions,creditsCost:costUnits/2,requiresConfirmation:requiresConfirmation(actions),approval:await signPlan(plan,env.OPENAI_API_KEY)});
  }catch(error){
    await rpc(auth,'release_ai_credit',{request_id:id,request_secret:requestSecret}).catch(()=>{});
    return json({error:error.message||'A IA está indisponível. Nenhum crédito foi consumido.'},503);
  }
}

async function execute(request,env,auth){
  if(!env.OPENAI_API_KEY)return json({error:'IA indisponível.'},503);
  let body,plan;
  try{const raw=await request.text();if(raw.length>150000)return json({error:'Pedido muito grande.'},413);body=JSON.parse(raw);plan=await verifyPlan(body.approval,auth.user.id,env.OPENAI_API_KEY)}catch{return json({error:'Plano inválido ou expirado. Envie o pedido novamente.'},400)}
  if(new URL(request.url).pathname!=='/api/cancel'&&requiresConfirmation(plan.actions)&&body.confirmed!==true)return json({error:'Confirme este plano antes de executar.'},409);
  const release=()=>rpc(auth,'release_ai_credit',{request_id:plan.id,request_secret:plan.requestSecret});
  if(new URL(request.url).pathname==='/api/cancel'){await release();return json({canceled:true});}
  try{
  const receipt=await rpc(auth,'get_ai_receipt',{operation_id:plan.id});
  if(receipt)return json(receipt);
  const [workspace]=await rpc(auth,'open_personal_workspace');
  if(workspace.revision!==plan.revision){await release();return json({error:'Seus dados mudaram. Atualize e envie o pedido novamente.'},409);}
  const next=structuredClone(workspace.payload),results=[];
  for(const action of plan.actions){
    const result=executeAction(next,action,{addMonths});
    if(!result.ok){await release();return json({error:'Nenhuma alteração foi salva: '+result.error},422);}
    results.push({name:action.name,title:action.arguments?.title||''});
  }
  validateWorkspace(next);
  const reply=results.length?'Concluído. '+results.map(r=>r.title?`“${r.title}”: alteração salva.`:'Alteração salva.').join(' '):plan.text||'Preciso de mais detalhes para ajudar.';
  next.chat.push({id:crypto.randomUUID(),role:'assistant',text:reply,at:new Date().toISOString()});next.chat=next.chat.slice(-80);
  const result=await rpc(auth,'commit_metered_ai_operation',{operation_id:plan.id,request_secret:plan.requestSecret,cost_units:plan.costUnits,expected_revision:plan.revision,next_payload:next,operation_result:{text:reply,completed:true}});
  return json(result);
  }catch(error){await release().catch(()=>{});throw error;}
}

function serve(pathname){
  const clean=pathname==='/'?'/landing.html':['/app','/app/'].includes(pathname)?'/index.html':pathname;
  const asset=ASSETS[clean]||(!pathname.includes('.')?ASSETS['/index.html']:null);
  if(!asset)return new Response('Não encontrado',{status:404});
  return new Response(Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0)),{headers:{'content-type':asset.type,'cache-control':clean==='/index.html'?'no-cache':'no-cache','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://slpsmklvdvibbtqbedxm.supabase.co; script-src 'self'; base-uri 'none'"}});
}

export default {async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/billing/'))return billing(request,env);
  if(['/api/chat','/api/execute','/api/cancel'].includes(url.pathname)){
    if(request.method!=='POST')return json({error:'Método não permitido.'},405);
    try{
      const auth=await authenticate(request);
      if(!auth)return json({error:'Entre na sua conta para conversar com a IA.'},401);
      return url.pathname==='/api/chat'?await chat(request,env,auth):await execute(request,env,auth);
    }catch(error){return json({error:error.message||'Serviço temporariamente indisponível.'},error.code==='40001'?409:503);}
  }
  if(!['GET','HEAD'].includes(request.method))return new Response('Método não permitido',{status:405});
  const response=serve(url.pathname);return request.method==='HEAD'?new Response(null,{status:response.status,headers:response.headers}):response;
}};
