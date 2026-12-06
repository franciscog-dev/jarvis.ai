begin;
-- A shared audit must never contain the author's private chat transcript.
create function private.audit_workspace() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_events(household_id,actor_id,table_name,operation,row_id,before_data,after_data)
  values(new.household_id,auth.uid(),tg_table_name,tg_op,new.id,
    jsonb_build_object('revision',old.revision),jsonb_build_object('revision',new.revision));
  return null;
end;
$$;
revoke all on function private.audit_workspace() from public,anon,authenticated;
drop trigger audit_change on public.personal_workspaces;
create trigger audit_change after update on public.personal_workspaces for each row execute function private.audit_workspace();
create index personal_workspaces_household_idx on public.personal_workspaces(household_id);
commit;
