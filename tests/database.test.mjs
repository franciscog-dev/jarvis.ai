import {before, after, test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const alice = '00000000-0000-4000-8000-000000000001';
const bob = '00000000-0000-4000-8000-000000000002';
const viewer = '00000000-0000-4000-8000-000000000003';
const editor = '00000000-0000-4000-8000-000000000004';
let homeA, homeB, accountA, accountB, categoryA, categoryB;

async function asUser(user, operation, role = 'authenticated') {
  return db.transaction(async tx => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user || '']);
    return operation(tx);
  });
}
const one = async (tx, sql, params = []) => (await tx.query(sql, params)).rows[0];

before(async () => {
  // Test harness only: production auth.users/auth.uid are owned by Supabase.
  await db.exec(`
    create role anon nologin;
    create role service_role nologin bypassrls;
    create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to authenticated, anon;
    grant execute on function auth.uid() to authenticated, anon;
    alter default privileges in schema public grant execute on functions to anon;
  `);
  for (const user of [alice, bob, viewer, editor]) {
    await db.query('insert into auth.users values ($1, now())', [user]);
  }
  const directory = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(directory)).filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, directory), 'utf8'));
  }
  homeA = (await asUser(alice, tx => one(tx, "select public.create_household('Casa A') as id"))).id;
  homeB = (await asUser(bob, tx => one(tx, "select public.create_household('Casa B') as id"))).id;
  await db.query("insert into public.household_members values ($1,$2,'viewer',now()),($1,$3,'editor',now())", [homeA, viewer, editor]);
  accountA = (await asUser(alice, tx => one(tx, "insert into public.accounts(household_id,name) values ($1,'Conta A') returning id", [homeA]))).id;
  accountB = (await asUser(bob, tx => one(tx, "insert into public.accounts(household_id,name) values ($1,'Conta B') returning id", [homeB]))).id;
  categoryA = (await asUser(alice, tx => one(tx, "insert into public.categories(household_id,name,kind) values ($1,'Compras','expense') returning id", [homeA]))).id;
  categoryB = (await asUser(bob, tx => one(tx, "insert into public.categories(household_id,name,kind) values ($1,'Compras','expense') returning id", [homeB]))).id;
});
after(() => db.close());

test('every cloud table has RLS and anonymous access is denied', async () => {
  const tables = (await db.query("select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'")).rows;
  assert.ok(tables.length >= 16);
  for (const table of tables) {
    assert.equal(table.relrowsecurity, true, table.relname);
    await assert.rejects(asUser(null, tx => tx.query(`select * from public.${table.relname}`), 'anon'), /permission denied/);
  }
  await assert.rejects(asUser(null, tx => tx.query("select public.create_household('Intruder')"), 'anon'), /permission denied/);
});

test('users cannot read or mutate another household or grant themselves membership', async () => {
  const result = await asUser(bob, tx => tx.query('select * from public.accounts where household_id=$1', [homeA]));
  assert.equal(result.rows.length, 0);
  assert.equal((await asUser(bob, tx => tx.query("update public.accounts set name='Hacked' where id=$1 returning id", [accountA]))).rows.length, 0);
  assert.equal((await asUser(bob, tx => tx.query('delete from public.accounts where id=$1 returning id', [accountA]))).rows.length, 0);
  await assert.rejects(asUser(bob, tx => tx.query("insert into public.accounts(household_id,name) values ($1,'Attack')", [homeA])), /row-level security/);
  await assert.rejects(asUser(bob, tx => tx.query("insert into public.household_members(household_id,user_id,role) values ($1,$2,'owner')", [homeA,bob])), /permission denied/);
  await assert.rejects(asUser(viewer, tx => tx.query("update public.household_members set role='owner' where user_id=$1", [viewer])), /permission denied/);
});

test('viewer reads only; editor can edit without impersonating author or moving rows', async () => {
  assert.equal((await asUser(viewer, tx => tx.query('select * from public.accounts where id=$1', [accountA]))).rows.length, 1);
  assert.equal((await asUser(viewer, tx => tx.query("update public.accounts set name='No' where id=$1 returning id", [accountA]))).rows.length, 0);
  await assert.rejects(asUser(viewer, tx => tx.query("insert into public.accounts(household_id,name) values ($1,'No')", [homeA])), /row-level security/);
  await asUser(editor, tx => tx.query("update public.accounts set name='Conta compartilhada' where id=$1", [accountA]));
  await assert.rejects(asUser(editor, tx => tx.query('update public.accounts set created_by=$1 where id=$2', [editor,accountA])), /immutable/);
  await assert.rejects(asUser(alice, tx => tx.query('update public.accounts set household_id=$1 where id=$2', [homeB,accountA])), /immutable|row-level security/);
  await assert.rejects(asUser(editor, tx => tx.query("insert into public.accounts(household_id,name,created_by) values ($1,'False author',$2)", [homeA,alice])), /row-level security/);
});

test('composite references prevent mixing accounts and categories from different families', async () => {
  const insert = 'insert into public.transactions(household_id,account_id,category_id,kind,title,amount_cents,due_on) values ($1,$2,$3,\'expense\',\'Compra\',6000,\'2026-09-14\')';
  await assert.rejects(asUser(alice, tx => tx.query(insert, [homeA,accountB,categoryA])), /foreign key/);
  await assert.rejects(asUser(alice, tx => tx.query(insert, [homeA,accountA,categoryB])), /foreign key/);
});

test('confirmed entries require settlement date; money is integer and prior dates are allowed', async () => {
  const sql = "insert into public.transactions(household_id,account_id,kind,title,amount_cents,due_on,status,occurred_on) values ($1,$2,'income','Receita',$3,'2025-02-01',$4,$5) returning id";
  await assert.rejects(asUser(alice, tx => tx.query(sql, [homeA,accountA,-1,'pending',null])), /check constraint/);
  await assert.rejects(asUser(alice, tx => tx.query(sql, [homeA,accountA,60.5,'pending',null])), /invalid input/);
  await assert.rejects(asUser(alice, tx => tx.query(sql, [homeA,accountA,6000,'confirmed',null])), /check constraint/);
  assert.ok((await asUser(alice, tx => one(tx, sql, [homeA,accountA,6000,'confirmed','2025-02-02']))).id);
});

test('installments are atomic, exact in cents, month-end safe and idempotent', async () => {
  const request = '11111111-1111-4111-8111-111111111111';
  const sql = 'select public.create_installment_plan($1,$2,$3,$4,$5,$6,$7,$8) as id';
  const args = [homeA,accountA,categoryA,'Notebook',10001,3,'2026-01-31',request];
  const plan = (await asUser(alice, tx => one(tx, sql, args))).id;
  assert.equal((await asUser(alice, tx => one(tx, sql, args))).id, plan);
  const parts = (await asUser(alice, tx => tx.query('select amount_cents, due_on::text, installment_number from public.transactions where installment_plan_id=$1 order by installment_number', [plan]))).rows;
  assert.deepEqual(parts.map(r => Number(r.amount_cents)), [3334,3334,3333]);
  assert.deepEqual(parts.map(r => r.due_on), ['2026-01-31','2026-02-28','2026-03-31']);
  await assert.rejects(asUser(alice, tx => tx.query(sql, [...args.slice(0,4),20000,...args.slice(5)])), /Idempotency/);
  await assert.rejects(asUser(bob, tx => tx.query(sql, args)), /permission/);
  await assert.rejects(asUser(viewer, tx => tx.query(sql, args)), /permission/);
  await assert.rejects(asUser(alice, tx => tx.query('update public.transactions set amount_cents=100 where installment_plan_id=$1', [plan])), /immutable/);
  await assert.rejects(asUser(alice, tx => tx.query('delete from public.transactions where installment_plan_id=$1', [plan])), /Cancel/);
  await asUser(alice, tx => tx.query("update public.transactions set status='cancelled' where installment_plan_id=$1 and installment_number=3", [plan]));
  const before = await one(db, 'select count(*)::int as count from public.installment_plans');
  await assert.rejects(asUser(alice, tx => tx.query(sql, [homeA,accountA,categoryB,'Cross-tenant purchase',1000,3,'2026-01-01',crypto.randomUUID()])), /foreign key/);
  assert.deepEqual(await one(db, 'select count(*)::int as count from public.installment_plans'), before);
});

test('audit is append-only and chat is private even between family members', async () => {
  const conversation = (await asUser(alice, tx => one(tx, 'insert into public.ai_conversations(household_id) values ($1) returning id', [homeA]))).id;
  await asUser(alice, tx => tx.query("insert into public.ai_messages(household_id,conversation_id,role,content) values ($1,$2,'user','Mensagem privada')", [homeA,conversation]));
  for (const user of [editor,viewer,bob]) {
    assert.equal((await asUser(user, tx => tx.query('select * from public.ai_conversations where id=$1', [conversation]))).rows.length, 0);
    assert.equal((await asUser(user, tx => tx.query('select * from public.ai_messages where conversation_id=$1', [conversation]))).rows.length, 0);
  }
  await assert.rejects(asUser(editor, tx => tx.query("insert into public.ai_messages(household_id,conversation_id,role,content) values ($1,$2,'user','Invasão')", [homeA,conversation])), /row-level security/);
  await assert.rejects(asUser(alice, tx => tx.query("insert into public.ai_messages(household_id,conversation_id,role,content) values ($1,$2,'assistant','Sucesso falso')", [homeA,conversation])), /row-level security/);
  const audit = (await asUser(alice, tx => tx.query('select * from public.audit_events where household_id=$1', [homeA]))).rows;
  assert.ok(audit.length > 0);
  assert.ok(audit.some(e => e.operation === 'UPDATE' && e.before_data && e.after_data));
  await assert.rejects(asUser(alice, tx => tx.query('delete from public.audit_events where household_id=$1', [homeA])), /permission denied/);
  await assert.rejects(asUser(alice, tx => tx.query("insert into public.ai_action_logs(household_id,conversation_id,requested_by,idempotency_key,tool_name,arguments,status) values ($1,$2,$3,$4,'delete_transaction','{}','completed')", [homeA,conversation,alice,crypto.randomUUID()])), /permission denied/);
});

test('new spaces start empty, without the prototype owner income or Diária Shake', async () => {
  for (const table of ['transactions','debts','recurrence_rules','installment_plans','budgets','reminders']) {
    assert.equal((await asUser(bob, tx => tx.query(`select * from public.${table} where household_id=$1`, [homeB]))).rows.length, 0);
  }
});

test('weekly forecasts skip Sundays and exceptions and never duplicate or confirm receipts', async () => {
  const rule = (await asUser(alice, tx => one(tx, `insert into public.recurrence_rules
    (household_id,account_id,title,kind,amount_cents,frequency,weekdays,starts_on,ends_on)
    values ($1,$2,'Diária Shake','income',6000,'weekly',array[1,2,3,4,5,6]::smallint[],'2026-09-14','2026-09-26') returning id`, [homeA,accountA]))).id;
  await asUser(alice, tx => tx.query("insert into public.recurrence_exceptions(household_id,recurrence_rule_id,occurred_on,reason) values ($1,$2,'2026-09-16','Folga')", [homeA,rule]));
  const project = (user, start='2026-09-01', end='2026-09-30') => asUser(user, tx => one(tx, 'select public.project_recurrence($1,$2,$3) as count', [rule,start,end]));
  assert.equal((await project(alice)).count, 11);
  assert.equal((await project(alice)).count, 0);
  const rows = (await asUser(alice, tx => tx.query('select due_on::text, status, occurred_on from public.transactions where recurrence_rule_id=$1 order by due_on', [rule]))).rows;
  assert.ok(rows.every(r => r.status === 'forecast' && r.occurred_on === null));
  assert.ok(!rows.some(r => ['2026-09-16','2026-09-20'].includes(r.due_on)));
  await assert.rejects(project(bob), /permission/);
  await assert.rejects(project(viewer), /permission/);
  await assert.rejects(project(alice,'2026-01-01','2030-01-01'), /Projection window/);
  await asUser(alice, tx => tx.query("update public.transactions set status='confirmed',occurred_on=due_on where recurrence_rule_id=$1 and due_on='2026-09-14'", [rule]));
  assert.equal((await project(alice)).count, 0);
  assert.equal((await asUser(alice, tx => one(tx, "select count(*)::int as count from public.transactions where recurrence_rule_id=$1 and status='confirmed'", [rule]))).count, 1);
});

test('monthly recurrence clamps February without drifting March and respects pause', async () => {
  const rule = (await asUser(alice, tx => one(tx, `insert into public.recurrence_rules
    (household_id,account_id,title,kind,amount_cents,frequency,starts_on)
    values ($1,$2,'Internet','expense',10000,'monthly','2028-01-31') returning id`, [homeA,accountA]))).id;
  await asUser(alice, tx => tx.query("select public.project_recurrence($1,'2028-01-01','2028-03-31')", [rule]));
  assert.deepEqual((await asUser(alice, tx => tx.query('select due_on::text from public.transactions where recurrence_rule_id=$1 order by due_on', [rule]))).rows.map(r => r.due_on), ['2028-01-31','2028-02-29','2028-03-31']);
  await asUser(alice, tx => tx.query('update public.recurrence_rules set enabled=false where id=$1', [rule]));
  assert.equal((await asUser(alice, tx => one(tx, "select public.project_recurrence($1,'2028-04-01','2028-06-30') as count", [rule]))).count, 0);
});

test('beta workspace is personal, initializes once and rejects stale saves', async () => {
  const open = user => asUser(user, tx => one(tx,'select * from public.open_personal_workspace()'));
  const first = await open(alice);
  assert.equal((await open(alice)).id,first.id);
  assert.equal(first.payload.settings.dailyShake.enabled,false);
  assert.equal(first.payload.transactions.length,0);
  await open(bob);
  assert.equal((await asUser(bob,tx=>tx.query('select * from public.personal_workspaces where id=$1',[first.id]))).rows.length,0);
  await assert.rejects(asUser(null,tx=>tx.query('select * from public.open_personal_workspace()'),'anon'),/permission denied/);
  await assert.rejects(asUser(alice,tx=>tx.query('update public.personal_workspaces set revision=90')),/permission denied/);
  const save=(revision,payload)=>asUser(alice,tx=>one(tx,'select public.save_personal_workspace($1,$2) as revision',[revision,payload]));
  assert.equal((await save(0,{...first.payload,opening:6000})).revision,1);
  await assert.rejects(save(0,first.payload),/Workspace changed/);
  assert.equal((await open(alice)).payload.opening,6000);
  await assert.rejects(save(1,{transactions:'invalid'}),/Invalid workspace/);
  assert.equal((await open(bob)).payload.opening,0);
});

test('workspace audit never copies private chat into household history',async()=>{
  const events=(await asUser(alice,tx=>tx.query("select before_data,after_data from public.audit_events where table_name='personal_workspaces'"))).rows;
  assert.ok(events.length>0);
  for(const event of events){assert.deepEqual(Object.keys(event.before_data),['revision']);assert.deepEqual(Object.keys(event.after_data),['revision']);}
});

test('AI commit is atomic and replay does not duplicate a saved operation',async()=>{
  const before=await asUser(alice,tx=>one(tx,'select * from public.open_personal_workspace()'));
  const operation=crypto.randomUUID(),next={...before.payload,opening:12000};
  const commit=()=>asUser(alice,tx=>one(tx,'select public.commit_ai_operation($1,$2,$3,$4) as result',[operation,before.revision,next,{completed:true,text:'Saved'}]));
  const first=await commit();assert.deepEqual(await commit(),first);
  const after=await asUser(alice,tx=>one(tx,'select * from public.open_personal_workspace()'));
  assert.equal(after.revision,before.revision+1);assert.equal(after.payload.opening,12000);
  assert.equal((await asUser(bob,tx=>one(tx,'select public.get_ai_receipt($1) as receipt',[operation]))).receipt,null);
  await assert.rejects(asUser(null,tx=>tx.query('select public.get_ai_receipt($1)',[operation]),'anon'),/permission denied/);
});

test('AI quota is enforced per authenticated user',async()=>{
  for(let i=0;i<30;i++)assert.equal((await asUser(alice,tx=>one(tx,'select public.consume_ai_request() as allowed'))).allowed,true);
  assert.equal((await asUser(alice,tx=>one(tx,'select public.consume_ai_request() as allowed'))).allowed,false);
  assert.equal((await asUser(bob,tx=>one(tx,'select public.consume_ai_request() as allowed'))).allowed,true);
});

test('onboarding is idempotent, preserves existing entries and starts only one trial',async()=>{
  const setup=user=>asUser(user,tx=>tx.query("select public.complete_onboarding('Teste','organize',50000)"));
  const before=await asUser(alice,tx=>one(tx,'select * from public.open_personal_workspace()'));
  await setup(alice);
  const first=await asUser(alice,tx=>one(tx,'select * from public.billing_accounts'));
  assert.equal(first.status,'trialing');assert.equal(first.plan,'plus');
  assert.equal(new Date(first.trial_ends_at)-new Date(first.trial_started_at),7*86400000);
  await setup(alice);
  const after=await asUser(alice,tx=>one(tx,'select * from public.open_personal_workspace()'));
  assert.equal(after.payload.opening,before.payload.opening);
  assert.equal(after.payload.settings.onboarding.version,1);
  assert.deepEqual((await asUser(alice,tx=>one(tx,'select trial_ends_at from public.billing_accounts'))).trial_ends_at,first.trial_ends_at);
  await assert.rejects(asUser(alice,tx=>tx.query("update public.billing_accounts set status='active'")),/permission denied/);
  assert.equal((await asUser(bob,tx=>tx.query('select * from public.billing_accounts where user_id=$1',[alice]))).rows.length,0);
});

test('expired trials preserve read/export access but refuse edits and AI',async()=>{
  await asUser(bob,tx=>tx.query("select public.complete_onboarding('Bob','forecast',0)"));
  await db.query("update public.billing_accounts set trial_ends_at=now()-interval '1 day' where user_id=$1",[bob]);
  const state=await asUser(bob,tx=>one(tx,'select * from public.open_personal_workspace()'));
  await assert.rejects(asUser(bob,tx=>tx.query('select public.save_personal_workspace($1,$2)',[state.revision,state.payload])),/teste terminou/);
  assert.equal((await asUser(bob,tx=>one(tx,'select public.consume_ai_request() as allowed'))).allowed,false);
});

async function creditUser(plan='plus'){
 const id=crypto.randomUUID();await db.query('insert into auth.users values($1,now())',[id]);
 await asUser(id,tx=>tx.query("select public.complete_onboarding('Credits','organize',0)"));
 await db.query("update public.billing_accounts set plan=$2,status='active',current_period_end=now()+interval '30 days' where user_id=$1",[id,plan]);return id;
}
const balance=id=>asUser(id,tx=>one(tx,'select public.get_ai_credit_balance() as value')).then(r=>r.value);
async function reserve(id){const key={id:crypto.randomUUID(),secret:crypto.randomUUID()+crypto.randomUUID()};key.units=(await asUser(id,tx=>one(tx,'select public.reserve_ai_credit($1,$2) as units',[key.id,key.secret]))).units;return key;}
async function charge(id,key,cost=2){const w=await asUser(id,tx=>one(tx,'select * from public.open_personal_workspace()'));return asUser(id,tx=>one(tx,'select public.commit_metered_ai_operation($1,$2,$3,$4,$5,$6) as result',[key.id,key.secret,cost,w.revision,w.payload,{completed:true}]));}

test('daily credits charge half for queries, one for actions, and release cancellations',async()=>{
 const id=await creditUser();assert.equal((await balance(id)).daily,2);
 const query=await reserve(id);assert.equal(query.units,2);assert.equal((await balance(id)).daily,1);
 await charge(id,query,1);assert.equal((await balance(id)).daily,1.5);
 await charge(id,query,1);assert.equal((await balance(id)).daily,1.5);
 const action=await reserve(id);await charge(id,action);assert.equal((await balance(id)).daily,.5);
 const canceled=await reserve(id);assert.equal(canceled.units,1);assert.equal((await balance(id)).daily,0);
 await asUser(id,tx=>tx.query('select public.release_ai_credit($1,$2)',[canceled.id,canceled.secret]));assert.equal((await balance(id)).daily,.5);
 const half=await reserve(id);await assert.rejects(charge(id,half,2),/insuficientes/);
 await db.query("update private.ai_credit_requests set expires_at=now()-interval '1 minute' where id=$1",[half.id]);assert.equal((await balance(id)).daily,.5);
});

test('credit reservations resist cross-user access and roll back charges on save conflict',async()=>{
 const id=await creditUser(),other=await creditUser('pro');assert.equal((await balance(other)).daily,5);
 const key=await reserve(id);await assert.rejects(charge(other,key),/Invalid reservation/);
 await asUser(other,tx=>tx.query('select public.release_ai_credit($1,$2)',[key.id,key.secret]));assert.equal((await balance(id)).daily,1);
 const w=await asUser(id,tx=>one(tx,'select * from public.open_personal_workspace()'));
 await assert.rejects(asUser(id,tx=>tx.query('select public.commit_metered_ai_operation($1,$2,2,$3,$4,$5)',[key.id,key.secret,w.revision+1,w.payload,{}])),/Workspace changed/);
 await asUser(id,tx=>tx.query('select public.release_ai_credit($1,$2)',[key.id,key.secret]));assert.equal((await balance(id)).daily,2);
 await assert.rejects(asUser(id,tx=>tx.query('select * from private.ai_wallets')),/permission denied/);
});

test('one-day advance cannot be chained and essential has no daily credits',async()=>{
 const id=await creditUser();await asUser(id,tx=>tx.query('select public.advance_ai_day()'));
 const b=await balance(id);assert.equal(b.daily,4);assert.equal(b.tomorrow,0);assert.equal(b.canAdvance,false);
 await assert.rejects(asUser(id,tx=>tx.query('select public.advance_ai_day()')),/não está disponível/);
 await db.query("update private.ai_credit_days set advance_in=0,advance_out=4 where user_id=$1 and day=(now() at time zone 'America/Sao_Paulo')::date",[id]);assert.equal((await balance(id)).canAdvance,false);
 const essential=await creditUser('essential');assert.equal((await balance(essential)).daily,0);assert.equal((await reserve(essential)).units,0);
});

test('Stripe credits require server confirmation, correct order and deduplicate paid sessions and refunds',async()=>{
 const id=await creditUser('essential');
 await db.exec("insert into public.credit_packages values(5,500,'plink_test','https://buy.stripe.com/test_credits',false,true)");
 const order=await asUser(id,tx=>one(tx,'select public.create_credit_order(5) as result'));const orderId=new URL(order.result.url).searchParams.get('client_reference_id');
 const args=[orderId,'cs_test','pi_test','plink_test',500,'brl',false];
 const fulfill=a=>db.query('select public.fulfill_credit_purchase($1,$2,$3,$4,$5,$6,$7)',a);
 await assert.rejects(asUser(id,tx=>tx.query('select public.fulfill_credit_purchase($1,$2,$3,$4,$5,$6,$7)',args)),/permission denied/);
 await assert.rejects(fulfill([...args.slice(0,4),100,...args.slice(5)]),/does not match/);
 await fulfill(args);await fulfill(args);assert.equal((await balance(id)).purchased,5);
 const key=await reserve(id);await charge(id,key,2);assert.equal((await balance(id)).purchased,4);
 await db.query("select public.refund_credit_purchase('pi_test',100)");await db.query("select public.refund_credit_purchase('pi_test',100)");assert.equal((await balance(id)).purchased,3);
 const other=await creditUser();assert.equal((await balance(other)).purchased,0);
 await assert.rejects(asUser(id,tx=>tx.query('select public.stripe_credit_webhook_configuration()')),/permission denied/);
});

test('conversational onboarding atomically saves the plan, preserves records and never renews a trial',async()=>{
 const user=viewer;
 const plan={version:1,income:300000,incomeKind:'fixed',scope:'personal',timing:'Dia 5',fixed:[{title:'Aluguel',amount:90000,category:'Moradia',day:10,essential:true}],variable:50000,annual:120000,debtMonthly:0,overdue:'no',reserve:100000,goal:'organize',percentages:{needs:50,wants:30,future:20}};
 const initial=await asUser(user,tx=>one(tx,'select * from public.open_personal_workspace()'));
 const call=(p,rev)=>asUser(user,tx=>tx.query('select public.complete_financial_onboarding($1,$2,$3,$4,$5)',['Teste','organize',5000,p,rev]));
 await assert.rejects(call({...plan,percentages:{needs:70,wants:30,future:20}},initial.revision),/100/);
 await call(plan,initial.revision);
 const state=await asUser(user,tx=>one(tx,'select * from public.open_personal_workspace()'));
 assert.deepEqual(state.payload.settings.financialPlan,plan);assert.deepEqual(state.payload.transactions,initial.payload.transactions);
 const billing=await asUser(user,tx=>one(tx,'select trial_ends_at from public.billing_accounts'));
 await assert.rejects(call(plan,initial.revision),/Workspace changed/);
 await call({...plan,income:400000},state.revision);
 assert.deepEqual((await asUser(user,tx=>one(tx,'select trial_ends_at from public.billing_accounts'))).trial_ends_at,billing.trial_ends_at);
 await assert.rejects(asUser(null,tx=>tx.query('select public.complete_financial_onboarding($1,$2,$3,$4,$5)',['X','organize',0,plan,0]),'anon'),/permission denied/);
});
