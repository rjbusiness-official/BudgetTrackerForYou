begin;
create table if not exists public.account_usernames (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z][a-z0-9_]{2,31}$')
);
alter table public.account_usernames enable row level security;
revoke all on public.account_usernames from anon, authenticated;
grant select on public.account_usernames to authenticated;
grant all on public.account_usernames to service_role;
drop policy if exists "Read own username" on public.account_usernames;
create policy "Read own username" on public.account_usernames for select to authenticated using ((select auth.uid()) = user_id);
-- Assign login aliases only. Auth email identities, passwords and budgets are untouched.
do $$
declare account record; candidate text;
begin
  for account in select id, email from auth.users where raw_app_meta_data->>'role' = 'user' loop
    if exists (select 1 from public.account_usernames where user_id = account.id) then continue; end if;
    candidate := lower(regexp_replace(split_part(account.email, '@', 1), '[^a-zA-Z0-9_]', '_', 'g'));
    if candidate !~ '^[a-z]' then candidate := 'user_' || candidate; end if;
    if length(candidate) < 3 then candidate := candidate || '_user'; end if;
    candidate := left(candidate, 23);
    if exists (select 1 from public.account_usernames where username = candidate) then candidate := candidate || '_' || left(account.id::text, 8); end if;
    insert into public.account_usernames (user_id, username) values (account.id, candidate);
  end loop;
end;
$$;
commit;
