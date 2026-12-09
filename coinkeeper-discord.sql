begin;

create table public.discord_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discord_user_id text not null unique check (discord_user_id ~ '^[0-9]{17,20}$'),
  linked_at timestamptz not null default now()
);

create table public.discord_link_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_digest text not null unique check (code_digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);

alter table public.discord_links enable row level security;
alter table public.discord_link_codes enable row level security;
revoke all on table public.discord_links, public.discord_link_codes
  from public, anon, authenticated;
grant select, insert, update, delete on table public.discord_links, public.discord_link_codes
  to service_role;

create function public.redeem_discord_link_code(p_digest text, p_discord_user_id text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  select c.user_id into owner_id
  from public.discord_link_codes c
  where c.code_digest = p_digest and c.expires_at > now()
  for update;

  if not found then
    return 'invalid';
  end if;

  insert into public.discord_links (user_id, discord_user_id)
  values (owner_id, p_discord_user_id)
  on conflict do nothing;

  if not exists (
    select 1 from public.discord_links l
    where l.user_id = owner_id and l.discord_user_id = p_discord_user_id
  ) then
    return 'already_linked';
  end if;

  delete from public.discord_link_codes where user_id = owner_id;
  return 'linked';
end;
$$;

create function public.unlink_discord_account(p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.discord_link_codes where user_id = p_user_id;
  delete from public.discord_links where user_id = p_user_id;
end;
$$;

revoke all on function public.redeem_discord_link_code(text, text) from public, anon, authenticated;
revoke all on function public.unlink_discord_account(uuid) from public, anon, authenticated;
grant execute on function public.redeem_discord_link_code(text, text) to service_role;
grant execute on function public.unlink_discord_account(uuid) to service_role;

commit;

select tablename, rowsecurity
from pg_catalog.pg_tables
where schemaname = 'public' and tablename in ('discord_links', 'discord_link_codes')
order by tablename;
