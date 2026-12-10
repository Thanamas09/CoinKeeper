begin;

alter table public.ledger_revisions add column if not exists custom_wallet_kinds jsonb not null default '[]'::jsonb
  check (jsonb_typeof(custom_wallet_kinds) = 'array');
alter table public.accounts add column if not exists wallet_kind text not null default 'spending';
alter table public.wallets add column if not exists wallet_kind text not null default 'spending';
alter table public.accounts drop constraint if exists accounts_wallet_kind_check;
alter table public.wallets drop constraint if exists wallets_wallet_kind_check;

create or replace function public.coinkeeper_read_ledger(owner_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'revision', coalesce((select revision from public.ledger_revisions where user_id = owner_id), 0),
    'custom_wallet_kinds', coalesce((select custom_wallet_kinds from public.ledger_revisions where user_id = owner_id), '[]'::jsonb),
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

create or replace function public.coinkeeper_write_ledger(owner_id uuid, expected_revision bigint, payload jsonb)
returns bigint language plpgsql set search_path = '' as $$
declare
  next_revision bigint;
begin
  insert into public.ledger_revisions (user_id) values (owner_id)
    on conflict (user_id) do nothing;
  update public.ledger_revisions
    set revision = revision + 1,
        custom_wallet_kinds = coalesce(payload -> 'custom_wallet_kinds', custom_wallet_kinds)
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
    wallets_enabled, archived, sort_order, wallet_kind
  )
    select owner_id, id, name, color, opening_satang, balance_adjustment_satang,
      wallets_enabled, archived, sort_order, coalesce(wallet_kind, 'spending')
    from jsonb_populate_recordset(null::public.accounts, payload -> 'accounts');
  insert into public.wallets (user_id, id, account_id, category_id, name, archived, sort_order, wallet_kind)
    select owner_id, id, account_id, category_id, name, archived, sort_order, coalesce(wallet_kind, 'spending')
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

commit;
