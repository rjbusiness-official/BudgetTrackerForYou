begin;

create table if not exists public.user_budgets (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  budget_state jsonb not null check (jsonb_typeof(budget_state) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_budgets enable row level security;
revoke all on public.user_budgets from anon, authenticated;
grant select, insert, update, delete on public.user_budgets to authenticated;
grant all on public.user_budgets to service_role;

-- One row per account; even the admin has no access to another user's finances.
-- Only accounts provisioned by the admin (trusted app_metadata) may use the app.
drop policy if exists "Read own budget" on public.user_budgets;
create policy "Read own budget" on public.user_budgets for select to authenticated
using ((select auth.uid()) = owner_id and (select auth.jwt()) -> 'app_metadata' ->> 'role' in ('user', 'admin'));

drop policy if exists "Insert own budget" on public.user_budgets;
create policy "Insert own budget" on public.user_budgets for insert to authenticated
with check ((select auth.uid()) = owner_id and (select auth.jwt()) -> 'app_metadata' ->> 'role' in ('user', 'admin'));

drop policy if exists "Update own budget" on public.user_budgets;
create policy "Update own budget" on public.user_budgets for update to authenticated
using ((select auth.uid()) = owner_id and (select auth.jwt()) -> 'app_metadata' ->> 'role' in ('user', 'admin'))
with check ((select auth.uid()) = owner_id and (select auth.jwt()) -> 'app_metadata' ->> 'role' in ('user', 'admin'));

drop policy if exists "Delete own budget" on public.user_budgets;
create policy "Delete own budget" on public.user_budgets for delete to authenticated
using ((select auth.uid()) = owner_id and (select auth.jwt()) -> 'app_metadata' ->> 'role' in ('user', 'admin'));

commit;
