begin;

grant usage on schema public to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'categories', 'accounts', 'wallets', 'entries', 'transfers',
    'monthly_budgets', 'account_budgets'
  ] loop
    execute format('grant select on table public.%I to authenticated', table_name);
    execute format(
      'create policy select_own_rows on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      table_name
    );
  end loop;
end
$$;

commit;

select
  p.tablename,
  t.rowsecurity,
  p.policyname,
  has_table_privilege('authenticated', format('public.%I', p.tablename), 'SELECT') as authenticated_can_read,
  has_table_privilege('anon', format('public.%I', p.tablename), 'SELECT') as anonymous_can_read,
  (
    has_table_privilege('authenticated', format('public.%I', p.tablename), 'INSERT')
    or has_table_privilege('authenticated', format('public.%I', p.tablename), 'UPDATE')
    or has_table_privilege('authenticated', format('public.%I', p.tablename), 'DELETE')
  ) as authenticated_can_write
from pg_catalog.pg_policies p
join pg_catalog.pg_tables t using (schemaname, tablename)
where p.schemaname = 'public' and p.policyname = 'select_own_rows'
  and p.tablename in (
    'categories', 'accounts', 'wallets', 'entries', 'transfers',
    'monthly_budgets', 'account_budgets'
  )
order by p.tablename;
