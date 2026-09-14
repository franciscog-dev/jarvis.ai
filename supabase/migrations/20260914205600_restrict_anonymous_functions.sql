begin;
-- Hosted Supabase may grant anon directly through default privileges.
revoke all on function public.create_household(text) from public, anon;
revoke all on function public.create_installment_plan(uuid,uuid,uuid,text,bigint,integer,date,uuid) from public, anon;
revoke all on function public.project_recurrence(uuid,date,date) from public, anon;
alter table private.operation_receipts enable row level security;
commit;
