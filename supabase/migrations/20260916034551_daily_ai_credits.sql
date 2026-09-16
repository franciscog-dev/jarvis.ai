begin;
-- One unit is half a credit. Only server-generated, sealed proposals know a reservation secret.
create table private.ai_credit_days (
 user_id uuid references auth.users(id), day date, used_units integer not null default 0 check(used_units>=0),
 advance_in integer not null default 0 check(advance_in>=0), advance_out integer not null default 0 check(advance_out>=0),
 primary key(user_id,day)
);
create table private.ai_wallets(user_id uuid primary key references auth.users(id),units integer not null default 0);
create table private.ai_credit_requests (
 id uuid primary key, user_id uuid not null references auth.users(id), secret_hash bytea not null, day date not null,
 daily_units integer not null check(daily_units between 0 and 2), paid_units integer not null check(paid_units between 0 and 2),
 state text not null default 'pending' check(state in ('pending','completed','released')),
 expires_at timestamptz not null default now()+interval '10 minutes', cost_units integer
);
create index ai_credit_pending on private.ai_credit_requests(user_id,expires_at) where state='pending';
alter table private.ai_credit_days enable row level security;
alter table private.ai_wallets enable row level security;
alter table private.ai_credit_requests enable row level security;
revoke all on private.ai_credit_days,private.ai_wallets,private.ai_credit_requests from public,anon,authenticated;

create function private.ai_entitlement(target uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('active',coalesce((status='trialing' and trial_ends_at>now()) or (status='active' and current_period_end>now()),false),
 'cap',case when status='trialing' and trial_ends_at>now() then 4 when status='active' and current_period_end>now() then case plan when 'plus' then 4 when 'pro' then 10 else 0 end else 0 end,
 'ends',case when status='trialing' then trial_ends_at else current_period_end end)
 from public.billing_accounts where user_id=target;
$$;
revoke all on function private.ai_entitlement(uuid) from public,anon,authenticated;

create function public.get_ai_credit_balance() returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); d date:=(now() at time zone 'America/Sao_Paulo')::date; e jsonb; cap integer; daily integer; paid integer; held_daily integer; held_paid integer; dayrow private.ai_credit_days; tomorrow private.ai_credit_days;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 e:=private.ai_entitlement(caller);cap:=coalesce((e->>'cap')::integer,0);
 select * into dayrow from private.ai_credit_days where user_id=caller and day=d;
 select * into tomorrow from private.ai_credit_days where user_id=caller and day=d+1;
 select coalesce(sum(daily_units) filter(where day=d),0),coalesce(sum(paid_units),0) into held_daily,held_paid
 from private.ai_credit_requests where user_id=caller and state='pending' and expires_at>now();
 daily:=greatest(0,cap+coalesce(dayrow.advance_in,0)-coalesce(dayrow.advance_out,0)-coalesce(dayrow.used_units,0)-held_daily);
 select greatest(0,units-held_paid) into paid from private.ai_wallets where user_id=caller;
 return jsonb_build_object('active',coalesce((e->>'active')::boolean,false),'daily',daily/2.0,'purchased',coalesce(paid,0)/2.0,'allowance',cap/2.0,
 'advanced',coalesce(dayrow.advance_in,0)/2.0,'owedToday',coalesce(dayrow.advance_out,0)/2.0,
 'tomorrow',greatest(0,cap-coalesce(tomorrow.advance_out,0))/2.0,
 'canAdvance',cap>0 and coalesce(dayrow.advance_in,0)=0 and coalesce(dayrow.advance_out,0)=0 and coalesce(tomorrow.advance_out,0)=0 and coalesce((e->>'ends')::timestamptz,now())>=((d+2)::timestamp at time zone 'America/Sao_Paulo'),
 'resetsAt',(d+1)::timestamp at time zone 'America/Sao_Paulo');
end;$$;
revoke all on function public.get_ai_credit_balance() from public,anon;
grant execute on function public.get_ai_credit_balance() to authenticated;

create function public.advance_ai_day() returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); d date:=(now() at time zone 'America/Sao_Paulo')::date; balance jsonb; cap integer;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(caller::text||'credits',0));
 balance:=public.get_ai_credit_balance();
 if not coalesce((balance->>'canAdvance')::boolean,false) then raise exception 'A cota de amanhã não está disponível para antecipação.';end if;
 cap:=((balance->>'allowance')::numeric*2)::integer;
 insert into private.ai_credit_days(user_id,day,advance_in) values(caller,d,cap) on conflict(user_id,day) do update set advance_in=excluded.advance_in;
 insert into private.ai_credit_days(user_id,day,advance_out) values(caller,d+1,cap) on conflict(user_id,day) do update set advance_out=excluded.advance_out;
 return public.get_ai_credit_balance();
end;$$;
revoke all on function public.advance_ai_day() from public,anon;
grant execute on function public.advance_ai_day() to authenticated;

create function public.reserve_ai_credit(request_id uuid,request_secret text) returns integer language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); b jsonb; daily integer; paid integer; used integer;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 if request_id is null or length(request_secret)<40 or length(request_secret)>150 then raise exception 'Invalid reservation';end if;
 perform pg_advisory_xact_lock(hashtextextended(caller::text||'credits',0));
 if exists(select 1 from private.ai_credit_requests where id=request_id) then raise exception 'Pedido já recebido. Atualize o histórico.';end if;
 b:=public.get_ai_credit_balance();
 if not (b->>'active')::boolean then return 0;end if;
 daily:=least(2,((b->>'daily')::numeric*2)::integer);
 paid:=least(2-daily,((b->>'purchased')::numeric*2)::integer);
 if daily+paid=0 then return 0;end if;
 insert into private.ai_usage(user_id,hour,requests) values(caller,date_trunc('hour',now()),1)
 on conflict(user_id,hour) do update set requests=private.ai_usage.requests+1 where private.ai_usage.requests<30 returning requests into used;
 if used is null then raise exception 'Muitas tentativas. Aguarde para enviar outra mensagem.';end if;
 insert into private.ai_credit_requests(id,user_id,secret_hash,day,daily_units,paid_units)
 values(request_id,caller,sha256(convert_to(request_secret,'UTF8')),(now() at time zone 'America/Sao_Paulo')::date,daily,paid);
 return daily+paid;
end;$$;
revoke all on function public.reserve_ai_credit(uuid,text) from public,anon;
grant execute on function public.reserve_ai_credit(uuid,text) to authenticated;

create function public.release_ai_credit(request_id uuid,request_secret text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||'credits',0));
 update private.ai_credit_requests set state='released' where id=request_id and user_id=auth.uid() and secret_hash=sha256(convert_to(request_secret,'UTF8')) and state='pending';
end;$$;
revoke all on function public.release_ai_credit(uuid,text) from public,anon;
grant execute on function public.release_ai_credit(uuid,text) to authenticated;

create function public.commit_metered_ai_operation(operation_id uuid,request_secret text,cost_units integer,expected_revision integer,next_payload jsonb,operation_result jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); r private.ai_credit_requests; daily integer; paid integer; result jsonb;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(caller::text||'credits',0));
 select * into r from private.ai_credit_requests where id=operation_id and user_id=caller and secret_hash=sha256(convert_to(request_secret,'UTF8'));
 if not found then raise exception 'Invalid reservation' using errcode='42501';end if;
 if r.state='completed' then return public.get_ai_receipt(operation_id);end if;
 if r.state<>'pending' or r.expires_at<=now() then raise exception 'A reserva expirou. Envie o pedido novamente.';end if;
 if cost_units is null or cost_units not in (1,2) or cost_units>r.daily_units+r.paid_units then raise exception 'Créditos insuficientes para esta ação.';end if;
 daily:=least(cost_units,r.daily_units);paid:=cost_units-daily;
 -- Saving and charging share one transaction: validation/conflict failures consume nothing.
 result:=public.commit_ai_operation(operation_id,expected_revision,next_payload,operation_result||jsonb_build_object('creditsUsed',cost_units/2.0));
 insert into private.ai_credit_days(user_id,day,used_units) values(caller,r.day,daily)
 on conflict(user_id,day) do update set used_units=private.ai_credit_days.used_units+excluded.used_units;
 if paid>0 then update private.ai_wallets set units=units-paid where user_id=caller;end if;
 update private.ai_credit_requests set state='completed',cost_units=commit_metered_ai_operation.cost_units where id=operation_id;
 return result;
end;$$;
revoke all on function public.commit_metered_ai_operation(uuid,text,integer,integer,jsonb,jsonb) from public,anon;
grant execute on function public.commit_metered_ai_operation(uuid,text,integer,integer,jsonb,jsonb) to authenticated;
-- Legacy endpoint is no longer used by the assistant; it cannot grant credits.
create table public.credit_packages (
 credits integer primary key check(credits in (1,5,10)),amount_cents integer not null check(amount_cents=credits*100),
 stripe_link_id text not null unique, checkout_url text not null check(checkout_url like 'https://buy.stripe.com/%'),
 livemode boolean not null default false, enabled boolean not null default false
);
alter table public.credit_packages enable row level security;
revoke all on public.credit_packages from public,anon,authenticated;
grant select on public.credit_packages to authenticated;
create policy read_credit_packages on public.credit_packages for select to authenticated using(enabled);
create table private.credit_orders(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),credits integer not null,amount_cents integer not null,stripe_link_id text not null,livemode boolean not null,created_at timestamptz not null default now());
create index credit_orders_user on private.credit_orders(user_id,created_at);
create table private.credit_payments(session_id text primary key,payment_intent text not null unique,order_id uuid not null references private.credit_orders(id),user_id uuid not null references auth.users(id),units integer not null,refunded_units integer not null default 0);
create table private.stripe_credit_configuration(singleton boolean primary key default true check(singleton),webhook_secret text not null,livemode boolean not null default false);
alter table private.credit_orders enable row level security;
alter table private.credit_payments enable row level security;
alter table private.stripe_credit_configuration enable row level security;
revoke all on private.credit_orders,private.credit_payments,private.stripe_credit_configuration from public,anon,authenticated;

create function public.create_credit_order(package_credits integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();p public.credit_packages;o uuid;e jsonb;
begin
 if caller is null then raise exception 'Authentication required' using errcode='42501';end if;
 e:=private.ai_entitlement(caller);
 if not coalesce((e->>'active')::boolean,false) then raise exception 'Ative um plano antes de comprar créditos.';end if;
 select * into p from public.credit_packages where credits=package_credits and enabled;
 if not found then raise exception 'Pacote não disponível.';end if;
 -- Reuse the current order; fulfillment deduplicates by paid session, not redirects.
 select id into o from private.credit_orders where user_id=caller and credits=p.credits and stripe_link_id=p.stripe_link_id and created_at>now()-interval '30 minutes' order by created_at desc limit 1;
 if o is null then insert into private.credit_orders(user_id,credits,amount_cents,stripe_link_id,livemode) values(caller,p.credits,p.amount_cents,p.stripe_link_id,p.livemode) returning id into o;end if;
 return jsonb_build_object('url',p.checkout_url||'?client_reference_id='||o::text,'testMode',not p.livemode);
end;$$;
revoke all on function public.create_credit_order(integer) from public,anon;
grant execute on function public.create_credit_order(integer) to authenticated;

create function public.stripe_credit_webhook_configuration() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('secret',webhook_secret,'livemode',livemode) from private.stripe_credit_configuration where singleton;
$$;
revoke all on function public.stripe_credit_webhook_configuration() from public,anon,authenticated;
grant execute on function public.stripe_credit_webhook_configuration() to service_role;

create function public.fulfill_credit_purchase(order_id uuid,session_id text,payment_intent text,stripe_link_id text,amount_cents integer,currency text,is_live boolean) returns void
language plpgsql security definer set search_path='' as $$
declare o private.credit_orders;
begin
 select * into o from private.credit_orders where id=order_id;
 if not found then raise exception 'Unknown credit order';end if;
 if o.stripe_link_id is distinct from stripe_link_id or o.amount_cents is distinct from amount_cents or currency is distinct from 'brl' or o.livemode is distinct from is_live or session_id is null or payment_intent is null then raise exception 'Payment does not match the order';end if;
 perform pg_advisory_xact_lock(hashtextextended(o.user_id::text||'credits',0));
 insert into private.credit_payments(session_id,payment_intent,order_id,user_id,units) values(session_id,payment_intent,o.id,o.user_id,o.credits*2) on conflict do nothing;
 if not found then return;end if;
 insert into private.ai_wallets(user_id,units) values(o.user_id,o.credits*2) on conflict(user_id) do update set units=private.ai_wallets.units+excluded.units;
end;$$;
revoke all on function public.fulfill_credit_purchase(uuid,text,text,text,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.fulfill_credit_purchase(uuid,text,text,text,integer,text,boolean) to service_role;

create function public.refund_credit_purchase(payment_id text,refunded_cents integer) returns void language plpgsql security definer set search_path='' as $$
declare p private.credit_payments;units_to_revoke integer;
begin
 select * into p from private.credit_payments where payment_intent=payment_id;
 if not found then raise exception 'Credit payment not recorded yet';end if;
 perform pg_advisory_xact_lock(hashtextextended(p.user_id::text||'credits',0));
 select * into p from private.credit_payments where payment_intent=payment_id;
 units_to_revoke:=least(p.units,ceil(greatest(0,refunded_cents)::numeric/50)::integer)-p.refunded_units;
 if units_to_revoke<=0 then return;end if;
 update private.credit_payments set refunded_units=refunded_units+units_to_revoke where payment_intent=payment_id;
 -- A spent refund can leave a debt against future top-ups; never silently recreate credits.
 update private.ai_wallets set units=units-units_to_revoke where user_id=p.user_id;
end;$$;
revoke all on function public.refund_credit_purchase(text,integer) from public,anon,authenticated;
grant execute on function public.refund_credit_purchase(text,integer) to service_role;
commit;
