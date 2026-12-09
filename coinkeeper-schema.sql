begin;

create table public.categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) > 0),
  name text not null check (length(name) between 1 and 60 and btrim(name) <> ''),
  kind text not null check (kind in ('income', 'expense')),
  primary key (user_id, id),
  unique (user_id, id, kind)
);

create table public.accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) > 0),
  name text not null check (length(name) between 1 and 60 and btrim(name) <> ''),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  opening_satang bigint not null check (opening_satang between 0 and 100000000000),
  balance_adjustment_satang bigint not null default 0
    check (balance_adjustment_satang between -9007199254740991 and 9007199254740991),
  wallets_enabled boolean not null,
  archived boolean not null default false,
  primary key (user_id, id)
);

create table public.wallets (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) > 0),
  account_id text not null,
  category_id text,
  name text not null check (length(name) between 1 and 60 and btrim(name) <> ''),
  archived boolean not null default false,
  primary key (user_id, id),
  unique (user_id, account_id, id),
  foreign key (user_id, account_id) references public.accounts(user_id, id),
  foreign key (user_id, category_id) references public.categories(user_id, id)
);

create table public.entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) > 0),
  kind text not null check (kind in ('income', 'expense')),
  category_id text not null,
  account_id text,
  wallet_id text,
  amount_satang bigint not null check (amount_satang between 1 and 100000000000),
  entry_date date not null check (entry_date between date '1900-01-01' and date '9999-12-31'),
  note text not null default '' check (length(note) <= 1000),
  description text check (length(description) <= 160),
  primary key (user_id, id),
  check (wallet_id is null or account_id is not null),
  foreign key (user_id, category_id, kind) references public.categories(user_id, id, kind),
  foreign key (user_id, account_id) references public.accounts(user_id, id),
  foreign key (user_id, account_id, wallet_id) references public.wallets(user_id, account_id, id)
);

create index entries_user_date_idx on public.entries (user_id, entry_date);
create index entries_user_kind_date_idx on public.entries (user_id, kind, entry_date);

create table public.transfers (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) > 0),
  from_account_id text not null,
  from_wallet_id text,
  to_account_id text not null,
  to_wallet_id text,
  amount_satang bigint not null check (amount_satang between 1 and 100000000000),
  transfer_date date not null check (transfer_date between date '1900-01-01' and date '9999-12-31'),
  note text not null default '' check (length(note) <= 1000),
  primary key (user_id, id),
  check (from_account_id <> to_account_id or from_wallet_id is distinct from to_wallet_id),
  foreign key (user_id, from_account_id) references public.accounts(user_id, id),
  foreign key (user_id, to_account_id) references public.accounts(user_id, id),
  foreign key (user_id, from_account_id, from_wallet_id) references public.wallets(user_id, account_id, id),
  foreign key (user_id, to_account_id, to_wallet_id) references public.wallets(user_id, account_id, id)
);

create table public.monthly_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_month text not null check (budget_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount_satang bigint not null check (amount_satang between 0 and 100000000000),
  primary key (user_id, budget_month)
);

create table public.account_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_month text not null,
  account_id text not null,
  amount_satang bigint not null check (amount_satang between 0 and 100000000000),
  primary key (user_id, budget_month, account_id),
  foreign key (user_id, budget_month) references public.monthly_budgets(user_id, budget_month) on delete cascade,
  foreign key (user_id, account_id) references public.accounts(user_id, id)
);

alter table public.categories enable row level security;
alter table public.accounts enable row level security;
alter table public.wallets enable row level security;
alter table public.entries enable row level security;
alter table public.transfers enable row level security;
alter table public.monthly_budgets enable row level security;
alter table public.account_budgets enable row level security;

revoke all on table public.categories, public.accounts, public.wallets,
  public.entries, public.transfers, public.monthly_budgets, public.account_budgets
  from public, anon, authenticated;

commit;

select tablename, rowsecurity
from pg_catalog.pg_tables
where schemaname = 'public'
  and tablename in ('categories', 'accounts', 'wallets', 'entries', 'transfers',
                    'monthly_budgets', 'account_budgets')
order by tablename;
