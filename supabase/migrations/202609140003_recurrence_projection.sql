begin;

-- A bounded projection creates forecasts, never pretends income was received.
-- It leaves already generated occurrences untouched when a rule changes.
create function public.project_recurrence(rule_id uuid, window_start date, window_end date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  rule public.recurrence_rules; day_date date; candidate date; month_start date;
  month_delta integer; eligible boolean; inserted integer; total_inserted integer := 0;
begin
  select * into rule from public.recurrence_rules where id = rule_id for update;
  if not found or not private.can_edit(rule.household_id) then
    raise exception 'Write permission required' using errcode = '42501';
  end if;
  if window_start is null or window_end is null or window_end < window_start or window_end - window_start > 366 then
    raise exception 'Projection window must be at most 367 days' using errcode = '23514';
  end if;
  if not rule.enabled then return 0; end if;
  day_date := greatest(window_start, rule.starts_on);
  while day_date <= least(window_end, coalesce(rule.ends_on, window_end)) loop
    if rule.frequency = 'weekly' then
      eligible := extract(dow from day_date)::smallint = any(rule.weekdays)
        and ((day_date - rule.starts_on) / 7) % rule.interval_count = 0;
    else
      month_start := date_trunc('month', day_date)::date;
      month_delta := (extract(year from day_date)::integer - extract(year from rule.starts_on)::integer) * 12
        + extract(month from day_date)::integer - extract(month from rule.starts_on)::integer;
      candidate := month_start + least(extract(day from rule.starts_on)::integer,
        extract(day from month_start + interval '1 month - 1 day')::integer) - 1;
      eligible := day_date = candidate and month_delta % rule.interval_count = 0;
    end if;
    if eligible and not exists(select 1 from public.recurrence_exceptions e where e.recurrence_rule_id = rule.id and e.occurred_on = day_date) then
      insert into public.transactions(household_id,account_id,category_id,kind,title,amount_cents,
        due_on,status,recurrence_rule_id,recurrence_on,source,created_by)
      values(rule.household_id,rule.account_id,rule.category_id,rule.kind,rule.title,rule.amount_cents,
        day_date,'forecast',rule.id,day_date,'recurrence',auth.uid())
      on conflict (recurrence_rule_id, recurrence_on) do nothing;
      get diagnostics inserted = row_count;
      total_inserted := total_inserted + inserted;
    end if;
    day_date := day_date + 1;
  end loop;
  return total_inserted;
end;
$$;
revoke all on function public.project_recurrence(uuid,date,date) from public;
grant execute on function public.project_recurrence(uuid,date,date) to authenticated;

commit;
