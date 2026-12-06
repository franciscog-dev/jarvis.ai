begin;
create table public.billing_accounts (
 user_id uuid primary key references auth.users(id),
 plan text not null default 'plus' check(plan in ('essential','plus','pro')),
 status text not null default 'none' check(status in ('none','trialing','active','past_due','canceled','unpaid','incomplete','incomplete_expired','paused')),
 trial_started_at timestamptz,
 trial_ends_at timestamptz,
 stripe_customer_id text unique,
 stripe_subscription_id text unique,
 current_period_end timestamptz,
 cancel_at_period_end boolean not null default false,
 last_event_created bigint not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.billing_accounts enable row level security;
revoke all on public.billing_accounts from public,anon,authenticated;
grant select on public.billing_accounts to authenticated;
grant all on public.billing_accounts to service_role;
create policy own_billing on public.billing_accounts for select to authenticated using(user_id=(select auth.uid()));
create table private.billing_events(id text primary key,created_at timestamptz not null default now());
create table private.ai_monthly_usage(user_id uuid not null references auth.users(id),period text not null,requests integer not null,primary key(user_id,period));
alter table private.billing_events enable row level security;
alter table private.ai_monthly_usage enable row level security;
revoke all on private.billing_events,private.ai_monthly_usage from public,anon,authenticated;

create function private.new_billing_account() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.billing_accounts(user_id) values(new.id) on conflict do nothing; return new; end;$$;
revoke all on function private.new_billing_account() from public,anon,authenticated;
create trigger jarvis_billing_account after insert on auth.users for each row execute function private.new_billing_account();

create function public.complete_onboarding(display_name text,primary_goal text,opening_cents bigint default null) returns void
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); w public.personal_workspaces; next_state jsonb;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 if length(display_name)>60 or primary_goal not in ('organize','debt','forecast') or abs(opening_cents)>9007199254740991 then raise exception 'Invalid setup';end if;
 perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
 select * into w from public.open_personal_workspace();
 if w.payload#>>'{settings,onboarding,version}'='1' then return;end if;
 insert into public.billing_accounts(user_id) values(caller) on conflict do nothing;
 update public.billing_accounts set status='trialing',plan='plus',trial_started_at=now(),trial_ends_at=now()+interval '7 days',updated_at=now()
 where user_id=caller and trial_started_at is null and status='none';
 update public.profiles set display_name=complete_onboarding.display_name where id=caller;
 next_state:=jsonb_set(w.payload,'{settings,onboarding}',jsonb_build_object('version',1,'name',display_name,'goal',primary_goal,'completedAt',now()));
 if opening_cents is not null and jsonb_array_length(w.payload->'transactions')=0 and (w.payload->>'opening')::bigint=0 then next_state:=jsonb_set(next_state,'{opening}',to_jsonb(opening_cents));end if;
 perform public.save_personal_workspace(w.revision,next_state);
end;$$;
revoke all on function public.complete_onboarding(text,text,bigint) from public,anon;
grant execute on function public.complete_onboarding(text,text,bigint) to authenticated;

create function private.enforce_workspace_access() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.billing_accounts;
begin
 select * into b from public.billing_accounts where user_id=auth.uid();
 -- Existing prototype accounts retain access until their first onboarding.
 if found and not ((b.status='trialing' and b.trial_ends_at>now()) or (b.status='active' and b.current_period_end>now())) then
 raise exception 'Seu teste terminou ou a assinatura não está ativa. Seus dados continuam disponíveis para leitura e backup.' using errcode='42501';end if;
 return new;
end;$$;
revoke all on function private.enforce_workspace_access() from public,anon,authenticated;
create trigger enforce_workspace_access before update on public.personal_workspaces for each row execute function private.enforce_workspace_access();

create or replace function public.consume_ai_request() returns boolean language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();b public.billing_accounts;cap integer;period_key text;used integer;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(caller::text||'ai-quota',0));
 select * into b from public.billing_accounts where user_id=caller;
 if found then
  if b.status='trialing' and b.trial_ends_at>now() then cap:=35;period_key:='trial';
  elsif b.status='active' and b.current_period_end>now() then cap:=case b.plan when 'plus' then 150 when 'pro' then 500 else 0 end;period_key:=to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM');
  else return false;end if;
  if cap=0 or coalesce((select requests from private.ai_monthly_usage where user_id=caller and period=period_key),0)>=cap then return false;end if;
 end if;
 insert into private.ai_usage(user_id,hour,requests) values(caller,date_trunc('hour',now()),1)
 on conflict(user_id,hour) do update set requests=private.ai_usage.requests+1 where private.ai_usage.requests<30 returning requests into used;
 if used is null then return false;end if;
 if period_key is not null then insert into private.ai_monthly_usage values(caller,period_key,1) on conflict(user_id,period) do update set requests=private.ai_monthly_usage.requests+1;end if;
 return true;
end;$$;

create function public.apply_billing_event(event_id text,event_created bigint,target_user uuid,new_plan text,new_status text,customer_id text,subscription_id text,period_end timestamptz,cancel_pending boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 insert into private.billing_events(id) values(event_id) on conflict do nothing;if not found then return;end if;
 insert into public.billing_accounts(user_id,plan,status,stripe_customer_id,stripe_subscription_id,current_period_end,cancel_at_period_end,last_event_created)
 values(target_user,new_plan,new_status,customer_id,subscription_id,period_end,cancel_pending,event_created)
 on conflict(user_id) do update set plan=excluded.plan,status=excluded.status,stripe_customer_id=excluded.stripe_customer_id,stripe_subscription_id=excluded.stripe_subscription_id,current_period_end=excluded.current_period_end,cancel_at_period_end=excluded.cancel_at_period_end,last_event_created=excluded.last_event_created,updated_at=now()
 where public.billing_accounts.last_event_created<=event_created;
end;$$;
revoke all on function public.apply_billing_event(text,bigint,uuid,text,text,text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.apply_billing_event(text,bigint,uuid,text,text,text,text,timestamptz,boolean) to service_role;
commit;
