-- First cloud schema. This migration never reads or replaces a browser vault.
begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id),
  display_name text not null default '' check (length(display_name) <= 100),
  currency text not null default 'BRL' check (currency = 'BRL'),
  timezone text not null default 'America/Sao_Paulo',
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members(user_id, household_id);
create unique index household_one_owner on public.household_members(household_id) where role = 'owner';

-- These helpers avoid recursive membership policies. No caller-supplied user ID.
create function private.is_member(space_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members
    where household_id = space_id and user_id = (select auth.uid()));
$$;
create function private.can_edit(space_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members
    where household_id = space_id and user_id = (select auth.uid()) and role in ('owner', 'editor'));
$$;
create function private.is_owner(space_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members
    where household_id = space_id and user_id = (select auth.uid()) and role = 'owner');
$$;
revoke all on function private.is_member(uuid), private.can_edit(uuid), private.is_owner(uuid) from public;
grant execute on function private.is_member(uuid), private.can_edit(uuid), private.is_owner(uuid) to authenticated;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  kind text not null default 'checking' check (kind in ('checking','cash','savings','credit_card')),
  opening_balance_cents bigint not null default 0 check (abs(opening_balance_cents) <= 9007199254740991),
  opening_on date not null default current_date,
  archived boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('income','expense')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  unique (household_id, kind, name)
);

create table public.recurrence_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  account_id uuid not null,
  category_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  kind text not null check (kind in ('income','expense')),
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  frequency text not null check (frequency in ('monthly','weekly')),
  interval_count integer not null default 1 check (interval_count between 1 and 120),
  weekdays smallint[] check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  starts_on date not null,
  ends_on date check (ends_on >= starts_on),
  enabled boolean not null default true,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (frequency <> 'weekly' or coalesce(cardinality(weekdays),0) > 0),
  unique (household_id, id),
  foreign key (household_id, account_id) references public.accounts(household_id, id),
  foreign key (household_id, category_id) references public.categories(household_id, id)
);

create table public.recurrence_exceptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  recurrence_rule_id uuid not null,
  occurred_on date not null,
  reason text not null default '' check (length(reason) <= 300),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recurrence_rule_id, occurred_on),
  foreign key (household_id, recurrence_rule_id) references public.recurrence_rules(household_id, id)
);

create table public.installment_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  account_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  total_cents bigint not null check (total_cents between 1 and 9007199254740991),
  installment_count integer not null check (installment_count between 2 and 120),
  first_due_on date not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_cents >= installment_count),
  unique (household_id, id),
  foreign key (household_id, account_id) references public.accounts(household_id, id)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  account_id uuid not null,
  category_id uuid,
  kind text not null check (kind in ('income','expense')),
  title text not null check (length(btrim(title)) between 1 and 120),
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  due_on date not null,
  occurred_on date,
  status text not null default 'pending' check (status in ('forecast','pending','confirmed','cancelled')),
  note text not null default '' check (length(note) <= 1000),
  recurrence_rule_id uuid,
  recurrence_on date,
  installment_plan_id uuid,
  installment_number integer check (installment_number between 1 and 120),
  source text not null default 'manual' check (source in ('manual','ai','import','recurrence')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'confirmed' or occurred_on is not null),
  check ((recurrence_rule_id is null) = (recurrence_on is null)),
  check ((installment_plan_id is null) = (installment_number is null)),
  check (recurrence_rule_id is null or installment_plan_id is null),
  check (installment_plan_id is null or kind = 'expense'),
  unique (household_id, id),
  unique (recurrence_rule_id, recurrence_on),
  unique (installment_plan_id, installment_number),
  foreign key (household_id, account_id) references public.accounts(household_id, id),
  foreign key (household_id, category_id) references public.categories(household_id, id),
  foreign key (household_id, recurrence_rule_id) references public.recurrence_rules(household_id, id),
  foreign key (household_id, installment_plan_id) references public.installment_plans(household_id, id)
);
create index transactions_month_idx on public.transactions(household_id, due_on, status);
create index transactions_account_idx on public.transactions(household_id, account_id, occurred_on);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  creditor text not null default '' check (length(creditor) <= 120),
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  responsible_user_id uuid,
  responsibility text not null default 'individual' check (responsibility in ('individual','shared','other')),
  responsible_label text not null default '' check (length(responsible_label) <= 100),
  urgency text not null default 'medium' check (urgency in ('low','medium','urgent')),
  status text not null default 'open' check (status in ('open','paid','cancelled')),
  due_on date,
  note text not null default '' check (length(note) <= 1000),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, responsible_user_id) references public.household_members(household_id, user_id)
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  category_id uuid not null,
  month date not null check (extract(day from month) = 1),
  amount_cents bigint not null check (amount_cents between 0 and 9007199254740991),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, category_id, month),
  foreign key (household_id, category_id) references public.categories(household_id, id)
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  remind_at timestamptz not null,
  timezone text not null default 'America/Sao_Paulo',
  completed_at timestamptz,
  note text not null default '' check (length(note) <= 1000),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reminders_due_idx on public.reminders(household_id, remind_at) where completed_at is null;

-- Chat is private to its author even within a shared financial space.
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  title text not null default 'Nova conversa' check (length(title) <= 120),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id)
);
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  conversation_id uuid not null,
  role text not null check (role in ('user','assistant')),
  content text not null check (length(content) between 1 and 12000),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (household_id, conversation_id) references public.ai_conversations(household_id, id)
);

-- Append-only audit of actual persisted changes. The client cannot forge success.
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  actor_id uuid references auth.users(id),
  table_name text not null,
  operation text not null,
  row_id uuid not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_events_space_idx on public.audit_events(household_id, created_at);
create table public.ai_action_logs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id),
  conversation_id uuid not null,
  requested_by uuid not null references auth.users(id),
  idempotency_key uuid not null,
  tool_name text not null,
  arguments jsonb not null,
  status text not null check (status in ('proposed','confirmed','completed','failed','cancelled')),
  result jsonb,
  created_at timestamptz not null default now(),
  unique (household_id, requested_by, idempotency_key),
  foreign key (household_id, conversation_id) references public.ai_conversations(household_id, id)
);
-- The Edge Function action executor will own writes to ai_action_logs.
-- No browser write grants or RPC that bypasses action validation are provided.

create function private.stamp_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.created_by <> old.created_by or new.created_at <> old.created_at
     or new.household_id <> old.household_id then
    raise exception 'Record identity is immutable' using errcode = '23514';
  end if;
  new.updated_at = now();
  return new;
end;
$$;
create function private.audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare row_data jsonb;
begin
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.audit_events(household_id, actor_id, table_name, operation, row_id, before_data, after_data)
  values ((row_data->>'household_id')::uuid, auth.uid(), tg_table_name, tg_op,
    (row_data->>'id')::uuid, case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end;
$$;
revoke all on function private.stamp_update(), private.audit_change() from public;

-- Grants are explicit: RLS alone does not define API privileges.
do $$
declare t text;
begin
  foreach t in array array['profiles','households','household_members','accounts','categories',
    'recurrence_rules','recurrence_exceptions','installment_plans','transactions','debts',
    'budgets','reminders','ai_conversations','ai_messages','audit_events','ai_action_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['accounts','categories','recurrence_rules','recurrence_exceptions',
    'installment_plans','transactions','debts','budgets','reminders'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy member_read on public.%I for select to authenticated using (private.is_member(household_id))', t);
    execute format('create policy editor_insert on public.%I for insert to authenticated with check (private.can_edit(household_id) and created_by = (select auth.uid()))', t);
    execute format('create policy editor_update on public.%I for update to authenticated using (private.can_edit(household_id)) with check (private.can_edit(household_id))', t);
    execute format('create policy editor_delete on public.%I for delete to authenticated using (private.can_edit(household_id))', t);
    execute format('create trigger stamp_update before update on public.%I for each row execute function private.stamp_update()', t);
    execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function private.audit_change()', t);
    execute format('create index %I on public.%I(household_id)', t || '_space_idx', t);
  end loop;
end;
$$;

grant select, insert on public.profiles to authenticated;
grant update(display_name, currency, timezone, theme) on public.profiles to authenticated;
create policy own_profile on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select on public.households, public.household_members to authenticated;
grant update(name) on public.households to authenticated;
create policy space_read on public.households for select to authenticated using (private.is_member(id));
create policy space_rename on public.households for update to authenticated using (private.is_owner(id)) with check (private.is_owner(id));
create policy membership_read on public.household_members for select to authenticated using (private.is_member(household_id));

grant select, insert, delete on public.ai_conversations to authenticated;
grant update(title) on public.ai_conversations to authenticated;
create policy own_conversations on public.ai_conversations for all to authenticated
  using (private.is_member(household_id) and created_by = (select auth.uid()))
  with check (private.is_member(household_id) and created_by = (select auth.uid()));
grant select, insert on public.ai_messages to authenticated;
create policy own_messages on public.ai_messages for select to authenticated using (
  private.is_member(household_id) and exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.created_by = (select auth.uid()))
);
create policy user_message on public.ai_messages for insert to authenticated with check (
  role = 'user' and created_by = (select auth.uid()) and private.is_member(household_id)
  and exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.created_by = (select auth.uid()))
);
grant select on public.audit_events, public.ai_action_logs to authenticated;
create policy audit_read on public.audit_events for select to authenticated using (private.is_member(household_id));
create policy own_actions on public.ai_action_logs for select to authenticated using (private.is_member(household_id) and requested_by = (select auth.uid()));

-- Auth invitations are not sent here. New members must accept an explicit invite
-- through a future server flow; clients cannot grant themselves membership.
create function public.create_household(space_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare space_id uuid; caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not exists(select 1 from auth.users where id = caller and email_confirmed_at is not null) then
    raise exception 'Email confirmation required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 0));
  if (select count(*) from public.household_members where user_id = caller and role = 'owner') >= 5 then
    raise exception 'Space limit reached' using errcode = '23514';
  end if;
  insert into public.profiles(id) values (caller) on conflict do nothing;
  insert into public.households(name, created_by) values (space_name, caller) returning id into space_id;
  insert into public.household_members(household_id, user_id, role) values (space_id, caller, 'owner');
  return space_id;
end;
$$;
revoke all on function public.create_household(text) from public;
grant execute on function public.create_household(text) to authenticated;

commit;
