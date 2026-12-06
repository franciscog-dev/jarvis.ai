begin;
-- Compose existing own-account RPCs under the caller's permissions. No new RLS bypass.
create function public.complete_financial_onboarding(display_name text,primary_goal text,opening_cents bigint,financial_plan jsonb,expected_revision integer)
returns void language plpgsql security invoker set search_path='' as $$
declare w record; next_state jsonb; k text; item jsonb; v numeric;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 if expected_revision is null then raise exception 'Revision required';end if;
 if jsonb_typeof(financial_plan) is distinct from 'object' or octet_length(financial_plan::text)>20000 or financial_plan->>'version' is distinct from '1' then raise exception 'Invalid plan';end if;
 if coalesce(financial_plan->>'incomeKind','') not in ('fixed','variable','mixed','none') or coalesce(financial_plan->>'scope','') not in ('personal','household') or coalesce(financial_plan->>'overdue','') not in ('yes','no','unknown') or coalesce(financial_plan->>'goal','') not in ('organize','debt','forecast') or jsonb_typeof(financial_plan->'timing') is distinct from 'string' or length(financial_plan->>'timing')>100 then raise exception 'Invalid profile';end if;
 foreach k in array array['income','variable','annual','debtMonthly','reserve'] loop
  if not financial_plan ? k or jsonb_typeof(financial_plan->k) not in ('null','number') then raise exception 'Invalid amount';end if;
  if financial_plan->>k is not null then v:=(financial_plan->>k)::numeric;if v<0 or v>100000000000 or v<>trunc(v) then raise exception 'Invalid amount';end if;end if;
 end loop;
 if jsonb_typeof(financial_plan->'percentages') is distinct from 'object' then raise exception 'Invalid percentages';end if;
 foreach k in array array['needs','wants','future'] loop
  if jsonb_typeof(financial_plan->'percentages'->k) is distinct from 'number' then raise exception 'Invalid percentages';end if;
  v:=(financial_plan->'percentages'->>k)::numeric;if v<0 or v>100 or v<>trunc(v) then raise exception 'Invalid percentages';end if;
 end loop;
 if (financial_plan#>>'{percentages,needs}')::integer+(financial_plan#>>'{percentages,wants}')::integer+(financial_plan#>>'{percentages,future}')::integer<>100 then raise exception 'Percentages must total 100';end if;
 if jsonb_typeof(financial_plan->'fixed') is distinct from 'array' or jsonb_array_length(financial_plan->'fixed')>20 then raise exception 'Invalid bills';end if;
 for item in select value from jsonb_array_elements(financial_plan->'fixed') loop
  if jsonb_typeof(item->'title') is distinct from 'string' or length(trim(item->>'title'))=0 or length(item->>'title')>80 or coalesce(item->>'category','') not in ('Moradia','Alimentação','Transporte','Saúde','Educação','Lazer','Assinaturas','Dívidas','Outros') or jsonb_typeof(item->'essential') is distinct from 'boolean' or jsonb_typeof(item->'amount') is distinct from 'number' then raise exception 'Invalid bill';end if;
  v:=(item->>'amount')::numeric;if v<=0 or v>100000000000 or v<>trunc(v) then raise exception 'Invalid bill amount';end if;
  if not item ? 'day' or jsonb_typeof(item->'day') not in ('null','number') then raise exception 'Invalid due day';end if;
  if item->>'day' is not null then v:=(item->>'day')::numeric;if v<1 or v>31 or v<>trunc(v) then raise exception 'Invalid due day';end if;end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select * into w from public.open_personal_workspace();
 if w.revision<>expected_revision then raise exception 'Workspace changed' using errcode='40001';end if;
 -- Trial is created at most once by the existing RPC. All writes roll back together.
 perform public.complete_onboarding(display_name,primary_goal,opening_cents);
 select * into w from public.open_personal_workspace();
 next_state:=jsonb_set(w.payload,'{settings,financialPlan}',financial_plan);
 next_state:=jsonb_set(next_state,'{settings,onboarding,name}',to_jsonb(coalesce(display_name,'')));
 next_state:=jsonb_set(next_state,'{settings,onboarding,goal}',to_jsonb(primary_goal));
 perform public.save_personal_workspace(w.revision,next_state);
end;$$;
revoke all on function public.complete_financial_onboarding(text,text,bigint,jsonb,integer) from public,anon;
grant execute on function public.complete_financial_onboarding(text,text,bigint,jsonb,integer) to authenticated;
commit;
