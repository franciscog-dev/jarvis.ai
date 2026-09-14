begin;

create table private.operation_receipts (
  household_id uuid not null references public.households(id),
  user_id uuid not null references auth.users(id),
  request_id uuid not null,
  arguments jsonb not null,
  result_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (household_id, user_id, request_id)
);
revoke all on private.operation_receipts from public, anon, authenticated;

-- A purchase and all its installments commit together. Retries reuse the result.
create function public.create_installment_plan(
  space_id uuid, target_account_id uuid, target_category_id uuid,
  purchase_title text, purchase_cents bigint, part_count integer,
  first_due date, request_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid(); plan_id uuid; existing private.operation_receipts;
  args jsonb; n integer; part bigint; remainder bigint; month_start date; due_date date;
begin
  if caller is null or not private.can_edit(space_id) then
    raise exception 'Write permission required' using errcode = '42501';
  end if;
  if request_id is null or purchase_cents is null or part_count is null or first_due is null
    or part_count not between 2 and 120 or purchase_cents < part_count or purchase_cents > 9007199254740991 then
    raise exception 'Invalid purchase or installment count' using errcode = '23514';
  end if;
  args := jsonb_build_array(target_account_id, target_category_id, purchase_title, purchase_cents, part_count, first_due);
  perform pg_advisory_xact_lock(hashtextextended(space_id::text || caller::text || request_id::text, 0));
  select * into existing from private.operation_receipts r
    where r.household_id = space_id and r.user_id = caller and r.request_id = create_installment_plan.request_id;
  if found then
    if existing.arguments <> args then raise exception 'Idempotency key reused with different arguments' using errcode = '23514'; end if;
    return existing.result_id;
  end if;
  -- Composite foreign keys also reject account/category IDs from another space.
  insert into public.installment_plans(household_id, account_id, title, total_cents, installment_count, first_due_on, created_by)
    values(space_id, target_account_id, purchase_title, purchase_cents, part_count, first_due, caller) returning id into plan_id;
  part := purchase_cents / part_count;
  remainder := purchase_cents % part_count;
  for n in 0..part_count - 1 loop
    month_start := (date_trunc('month', first_due) + make_interval(months => n))::date;
    due_date := month_start + least(extract(day from first_due)::integer,
      extract(day from (month_start + interval '1 month - 1 day'))::integer) - 1;
    insert into public.transactions(household_id, account_id, category_id, kind, title, amount_cents,
      due_on, status, installment_plan_id, installment_number, created_by)
    values(space_id, target_account_id, target_category_id, 'expense', purchase_title,
      part + case when n < remainder then 1 else 0 end, due_date, 'pending', plan_id, n + 1, caller);
  end loop;
  insert into private.operation_receipts(household_id,user_id,request_id,arguments,result_id)
    values(space_id,caller,request_id,args,plan_id);
  return plan_id;
end;
$$;
revoke all on function public.create_installment_plan(uuid,uuid,uuid,text,bigint,integer,date,uuid) from public;
grant execute on function public.create_installment_plan(uuid,uuid,uuid,text,bigint,integer,date,uuid) to authenticated;
revoke insert, update, delete on public.installment_plans from authenticated;

create function private.check_transaction_links() returns trigger
language plpgsql set search_path = '' as $$
declare plan public.installment_plans; rule public.recurrence_rules;
begin
  if tg_op = 'DELETE' then
    if old.installment_plan_id is not null then
      raise exception 'Cancel an installment instead of deleting its purchase history' using errcode = '23514';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.installment_plan_id is not null and (
    new.installment_plan_id is distinct from old.installment_plan_id or
    new.installment_number is distinct from old.installment_number or
    new.amount_cents <> old.amount_cents or new.account_id <> old.account_id
  ) then raise exception 'Purchase structure is immutable' using errcode = '23514'; end if;
  if new.installment_plan_id is not null then
    select * into plan from public.installment_plans where id = new.installment_plan_id and household_id = new.household_id;
    if not found or new.installment_number > plan.installment_count or new.account_id <> plan.account_id
      or new.amount_cents <> plan.total_cents / plan.installment_count +
        (case when new.installment_number <= plan.total_cents % plan.installment_count then 1 else 0 end) then
      raise exception 'Installment does not match purchase' using errcode = '23514';
    end if;
  end if;
  if new.recurrence_rule_id is not null then
    select * into rule from public.recurrence_rules where id = new.recurrence_rule_id and household_id = new.household_id;
    if not found or rule.account_id <> new.account_id or rule.kind <> new.kind then
      raise exception 'Occurrence does not match recurrence' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.check_transaction_links() from public;
create trigger check_transaction_links before insert or update or delete on public.transactions
  for each row execute function private.check_transaction_links();

commit;
