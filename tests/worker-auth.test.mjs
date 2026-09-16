import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/worker.js';
test('AI endpoint refuses requests without a Supabase session before calling OpenAI',async()=>{
  const response=await worker.fetch(new Request('https://jarvis.invalid/api/chat',{method:'POST',body:'{}'}),{});
  assert.equal(response.status,401);
  assert.match((await response.json()).error,/conta/);
});

test('server reads trusted state and commits a signed action before acknowledging it',async()=>{
  const original=globalThis.fetch;
  const user={id:'00000000-0000-4000-8000-000000000021',email_confirmed_at:'2026-01-01'};
  let revision=0,receipt=null,state={transactions:[],debts:[],reminders:[],chat:[{role:'user',text:'Lance 60 reais'}],opening:0,budgets:{},settings:{dailyShake:{enabled:false,amount:6000,startDate:'2026-01-01',endDate:'',holidays:[]}}};
  globalThis.fetch=async(url,options)=>{
    const respond=value=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}});
    if(url.endsWith('/auth/v1/user'))return respond(user);
    if(url.endsWith('/reserve_ai_credit'))return respond(2);
    if(url.endsWith('/release_ai_credit'))return respond(null);
    if(url.endsWith('/open_personal_workspace'))return respond([{revision,payload:state}]);
    if(url.endsWith('/get_ai_receipt'))return respond(receipt);
    if(url.endsWith('/commit_metered_ai_operation')){const args=JSON.parse(options.body);assert.equal(args.cost_units,2);assert.ok(args.request_secret.length>=40);assert.equal(args.expected_revision,revision);state=args.next_payload;receipt={...args.operation_result,revision:++revision};return respond(receipt);}
    if(url.includes('api.openai.com')){
      assert.ok(!options.body.includes('UNTRUSTED_CLIENT_CONTEXT'));
      return respond({output:[{type:'function_call',name:'create_transaction',arguments:JSON.stringify({type:'income',title:'Shake',amount_reais:60,date:'2026-09-15',confirmed:true,schedule:'once',category:'Renda extra'})}]});
    }
    throw Error('Unexpected request '+url);
  };
  const request=(path,body)=>new Request('https://jarvis.invalid'+path,{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify(body)});
  try{
    const env={OPENAI_API_KEY:'test-server-only'};
    const planned=await worker.fetch(request('/api/chat',{message:'Lance 60 reais',context:{secret:'UNTRUSTED_CLIENT_CONTEXT'}}),env);
    assert.equal(planned.status,200);const plan=await planned.json();assert.equal(state.transactions.length,0);
    const executed=await worker.fetch(request('/api/execute',{approval:plan.approval,confirmed:true}),env);
    assert.equal(executed.status,200);assert.equal((await executed.json()).completed,true);
    assert.equal(state.transactions.length,1);assert.equal(state.transactions[0].amount,6000);assert.equal(state.chat.at(-1).role,'assistant');
    await worker.fetch(request('/api/execute',{approval:plan.approval,confirmed:true}),env);assert.equal(state.transactions.length,1);
  }finally{globalThis.fetch=original;}
});
