begin;

alter table public.categories add column sort_order integer not null default 0;
alter table public.accounts add column sort_order integer not null default 0;
alter table public.wallets add column sort_order integer not null default 0;
alter table public.entries add column sort_order integer not null default 0;
alter table public.transfers add column sort_order integer not null default 0;

create table public.ledger_revisions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0)
);
alter table public.ledger_revisions enable row level security;
revoke all on table public.ledger_revisions from public, anon, authenticated;
grant select, insert, update, delete on table
  public.ledger_revisions, public.categories, public.accounts, public.wallets,
  public.entries, public.transfers, public.monthly_budgets, public.account_budgets
  to service_role;

create function public.coinkeeper_read_ledger(owner_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'revision', coalesce((select revision from public.ledger_revisions where user_id = owner_id), 0),
    'categories', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.categories r where r.user_id = owner_id), '[]'::jsonb),
    'accounts', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.accounts r where r.user_id = owner_id), '[]'::jsonb),
    'wallets', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.wallets r where r.user_id = owner_id), '[]'::jsonb),
    'entries', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.entries r where r.user_id = owner_id), '[]'::jsonb),
    'transfers', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order, r.id)
      from public.transfers r where r.user_id = owner_id), '[]'::jsonb),
    'monthly_budgets', coalesce((select jsonb_agg(to_jsonb(r) order by r.budget_month)
      from public.monthly_budgets r where r.user_id = owner_id), '[]'::jsonb),
    'account_budgets', coalesce((select jsonb_agg(to_jsonb(r) order by r.budget_month, r.account_id)
      from public.account_budgets r where r.user_id = owner_id), '[]'::jsonb)
  );
$$;

create function public.coinkeeper_write_ledger(owner_id uuid, expected_revision bigint, payload jsonb)
returns bigint language plpgsql set search_path = '' as $$
declare
  next_revision bigint;
begin
  insert into public.ledger_revisions (user_id) values (owner_id)
    on conflict (user_id) do nothing;
  update public.ledger_revisions
    set revision = revision + 1
    where user_id = owner_id and revision = expected_revision
    returning revision into next_revision;
  if not found then
    return null;
  end if;

  delete from public.account_budgets where user_id = owner_id;
  delete from public.monthly_budgets where user_id = owner_id;
  delete from public.transfers where user_id = owner_id;
  delete from public.entries where user_id = owner_id;
  delete from public.wallets where user_id = owner_id;
  delete from public.accounts where user_id = owner_id;
  delete from public.categories where user_id = owner_id;

  insert into public.categories (user_id, id, name, kind, sort_order)
    select owner_id, id, name, kind, sort_order
    from jsonb_populate_recordset(null::public.categories, payload -> 'categories');
  insert into public.accounts (
    user_id, id, name, color, opening_satang, balance_adjustment_satang,
    wallets_enabled, archived, sort_order
  )
    select owner_id, id, name, color, opening_satang, balance_adjustment_satang,
      wallets_enabled, archived, sort_order
    from jsonb_populate_recordset(null::public.accounts, payload -> 'accounts');
  insert into public.wallets (user_id, id, account_id, category_id, name, archived, sort_order)
    select owner_id, id, account_id, category_id, name, archived, sort_order
    from jsonb_populate_recordset(null::public.wallets, payload -> 'wallets');
  insert into public.entries (
    user_id, id, kind, category_id, account_id, wallet_id, amount_satang,
    entry_date, note, description, sort_order
  )
    select owner_id, id, kind, category_id, account_id, wallet_id, amount_satang,
      entry_date, note, description, sort_order
    from jsonb_populate_recordset(null::public.entries, payload -> 'entries');
  insert into public.transfers (
    user_id, id, from_account_id, from_wallet_id, to_account_id, to_wallet_id,
    amount_satang, transfer_date, note, sort_order
  )
    select owner_id, id, from_account_id, from_wallet_id, to_account_id, to_wallet_id,
      amount_satang, transfer_date, note, sort_order
    from jsonb_populate_recordset(null::public.transfers, payload -> 'transfers');
  insert into public.monthly_budgets (user_id, budget_month, amount_satang)
    select owner_id, budget_month, amount_satang
    from jsonb_populate_recordset(null::public.monthly_budgets, payload -> 'monthly_budgets');
  insert into public.account_budgets (user_id, budget_month, account_id, amount_satang)
    select owner_id, budget_month, account_id, amount_satang
    from jsonb_populate_recordset(null::public.account_budgets, payload -> 'account_budgets');

  return next_revision;
end;
$$;

revoke all on function public.coinkeeper_read_ledger(uuid) from public, anon, authenticated;
revoke all on function public.coinkeeper_write_ledger(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.coinkeeper_read_ledger(uuid) to service_role;
grant execute on function public.coinkeeper_write_ledger(uuid, bigint, jsonb) to service_role;

commit;
