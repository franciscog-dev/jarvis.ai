begin;
create table private.ai_receipts (
  user_id uuid not null references auth.users(id),
  operation_id uuid not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(user_id,operation_id)
);
create table private.ai_usage (
  user_id uuid not null references auth.users(id),
  hour timestamptz not null,
  requests integer not null,
  primary key(user_id,hour)
);
alter table private.ai_receipts enable row level security;
alter table private.ai_usage enable row level security;
revoke all on private.ai_receipts,private.ai_usage from public,anon,authenticated;
create function public.consume_ai_request() returns boolean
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
create function public.get_ai_receipt(operation_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select result from private.ai_receipts r where r.user_id=auth.uid() and r.operation_id=get_ai_receipt.operation_id;
$$;
create function public.commit_ai_operation(operation_id uuid,expected_revision integer,next_payload jsonb,operation_result jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); prior jsonb; revision integer;
begin
  if caller is null or operation_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text||operation_id::text,0));
  select result into prior from private.ai_receipts r where r.user_id=caller and r.operation_id=commit_ai_operation.operation_id;
  if found then return prior; end if;
  if jsonb_typeof(operation_result) is distinct from 'object' or octet_length(operation_result::text)>16000 then raise exception 'Invalid result'; end if;
  revision:=public.save_personal_workspace(expected_revision,next_payload);
  prior:=operation_result||jsonb_build_object('revision',revision);
  insert into private.ai_receipts(user_id,operation_id,result) values(caller,operation_id,prior);
  return prior;
end;
$$;
revoke all on function public.consume_ai_request(),public.get_ai_receipt(uuid),public.commit_ai_operation(uuid,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.consume_ai_request(),public.get_ai_receipt(uuid),public.commit_ai_operation(uuid,integer,jsonb,jsonb) to authenticated;
commit;
