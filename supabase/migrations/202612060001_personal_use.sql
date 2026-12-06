-- Migração de uso pessoal (06/12/2026).
--
-- O Jarvis deixa de ser um produto com planos e cobrança e passa a ser um
-- projeto pessoal, sem assinaturas, sem créditos pagos e sem trial.
-- A cobrança nunca processou pagamentos reais (modo teste, desativada).
--
-- A partir daqui:
-- - o acesso de edição não depende de trial ou assinatura ativa;
-- - o onboarding só salva nome, objetivo e saldo inicial;
-- - a IA usa só o limite simples de consume_ai_request (30 pedidos por
--   hora, por usuário), que já existia antes da versão com planos;
-- - as tabelas e funções de cobrança e de créditos pagos são removidas.
--
-- As migrações antigas são mantidas como histórico. Esta migração desfaz
-- a parte de cobrança; para aplicar num banco que já rodou as anteriores,
-- basta aplicar este arquivo depois delas, na ordem.
begin;

-- 1. Edição sem depender de trial/assinatura.
drop trigger if exists enforce_workspace_access on public.personal_workspaces;
drop function if exists private.enforce_workspace_access();

-- 2. Sem criar conta de cobrança ao cadastrar usuário.
drop trigger if exists jarvis_billing_account on auth.users;
drop function if exists private.new_billing_account();

-- 3. Remove as funções de créditos e cobrança.
drop function if exists public.get_ai_credit_balance();
drop function if exists public.advance_ai_day();
drop function if exists public.reserve_ai_credit(uuid, text);
drop function if exists public.release_ai_credit(uuid, text);
drop function if exists public.commit_metered_ai_operation(uuid, text, integer, integer, jsonb, jsonb);
drop function if exists public.create_credit_order(integer);
drop function if exists public.fulfill_credit_purchase(uuid, text, text, text, integer, text, boolean);
drop function if exists public.refund_credit_purchase(text, integer);
drop function if exists public.stripe_credit_webhook_configuration();
drop function if exists public.apply_billing_event(text, bigint, uuid, text, text, text, text, timestamptz, boolean);
drop function if exists private.ai_entitlement(uuid);
drop function if exists public.complete_onboarding(text, text, bigint);

-- 4. Remove as tabelas de cobrança e de créditos pagos.
drop table if exists public.credit_packages cascade;
drop table if exists private.credit_orders cascade;
drop table if exists private.credit_payments cascade;
drop table if exists private.stripe_credit_configuration cascade;
drop table if exists private.billing_events cascade;
drop table if exists private.ai_monthly_usage cascade;
drop table if exists private.ai_credit_days cascade;
drop table if exists private.ai_wallets cascade;
drop table if exists private.ai_credit_requests cascade;
drop table if exists public.billing_accounts cascade;

-- 5. Onboarding pessoal: só salva nome, objetivo e saldo inicial.
-- Mesma assinatura da versão anterior, para o front-end não mudar.
create function public.complete_onboarding(display_name text, primary_goal text, opening_cents bigint default null) returns void
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); w public.personal_workspaces; next_state jsonb;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 if length(display_name)>60 or primary_goal not in ('organize','debt','forecast') or abs(opening_cents)>9007199254740991 then raise exception 'Invalid setup';end if;
 perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
 select * into w from public.open_personal_workspace();
 if w.payload#>>'{settings,onboarding,version}'='1' then return;end if;
 update public.profiles set display_name=complete_onboarding.display_name where id=caller;
 next_state:=jsonb_set(w.payload,'{settings,onboarding}',jsonb_build_object('version',1,'name',display_name,'goal',primary_goal,'completedAt',now()));
 if opening_cents is not null and jsonb_array_length(w.payload->'transactions')=0 and (w.payload->>'opening')::bigint=0 then next_state:=jsonb_set(next_state,'{opening}',to_jsonb(opening_cents));end if;
 perform public.save_personal_workspace(w.revision,next_state);
end;$$;
revoke all on function public.complete_onboarding(text,text,bigint) from public,anon;
grant execute on function public.complete_onboarding(text,text,bigint) to authenticated;

-- 6. Limite simples da IA: 30 pedidos por hora, por usuário. Sem planos,
-- sem créditos, sem compra. É a versão que existia antes da cobrança.
create or replace function public.consume_ai_request() returns boolean
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); used integer;
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  insert into private.ai_usage(user_id,hour,requests) values(caller,date_trunc('hour',now()),1)
  on conflict(user_id,hour) do update set requests=private.ai_usage.requests+1
    where private.ai_usage.requests<30 returning requests into used;
  return used is not null;
end;
$$;
revoke all on function public.consume_ai_request() from public,anon,authenticated;
grant execute on function public.consume_ai_request() to authenticated;
commit;
