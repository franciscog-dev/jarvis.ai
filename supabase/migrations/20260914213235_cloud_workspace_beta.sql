-- Compatibility storage for the beta client. The normalized financial model
-- remains available; this document is not a mirror of those tables.
begin;
create table public.personal_workspaces (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  created_by uuid not null unique references auth.users(id),
  payload jsonb not null default '{"transactions":[],"debts":[],"reminders":[],"chat":[],"budgets":{},"opening":0,"settings":{"dailyShake":{"enabled":false,"amount":6000,"startDate":"2026-01-01","endDate":"","holidays":[]}}}',
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 5000000)
);
alter table public.personal_workspaces enable row level security;
revoke all on public.personal_workspaces from public, anon, authenticated;
grant select on public.personal_workspaces to authenticated;
create policy own_workspace on public.personal_workspaces for select to authenticated
  using (created_by = (select auth.uid()) and private.is_member(household_id));
create trigger audit_change after update on public.personal_workspaces for each row execute function private.audit_change();

create function public.open_personal_workspace() returns setof public.personal_workspaces
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); space_id uuid;
begin
  if caller is null or not exists(select 1 from auth.users where id=caller and email_confirmed_at is not null) then
    raise exception 'Confirmed account required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  if not exists(select 1 from public.personal_workspaces where created_by=caller) then
    space_id := public.create_household('Meu espaço');
    insert into public.personal_workspaces(household_id,created_by) values(space_id,caller);
  end if;
  return query select w.* from public.personal_workspaces w where w.created_by=caller and private.is_member(w.household_id);
end;
$$;
create function public.save_personal_workspace(expected_revision integer, next_payload jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare new_revision integer; caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if jsonb_typeof(next_payload) is distinct from 'object'
    or jsonb_typeof(next_payload->'transactions') is distinct from 'array'
    or jsonb_typeof(next_payload->'debts') is distinct from 'array'
    or jsonb_typeof(next_payload->'reminders') is distinct from 'array'
    or jsonb_typeof(next_payload->'chat') is distinct from 'array'
    or jsonb_typeof(next_payload->'budgets') is distinct from 'object'
    or jsonb_typeof(next_payload->'settings') is distinct from 'object'
    or jsonb_typeof(next_payload->'opening') is distinct from 'number'
    or octet_length(next_payload::text)>5000000 then
    raise exception 'Invalid workspace' using errcode='23514';
  end if;
  update public.personal_workspaces w set payload=next_payload,revision=w.revision+1,updated_at=now()
  where w.created_by=caller and w.revision=expected_revision and private.can_edit(w.household_id)
  returning w.revision into new_revision;
  if new_revision is null then raise exception 'Workspace changed. Reload before saving.' using errcode='40001'; end if;
  return new_revision;
end;
$$;
revoke all on function public.open_personal_workspace(),public.save_personal_workspace(integer,jsonb) from public,anon,authenticated;
grant execute on function public.open_personal_workspace(),public.save_personal_workspace(integer,jsonb) to authenticated;
commit;
