-- One-time operation. Target ONLY BudgetTrackerForYou (ntvaylvjqeculcgdsanw).
-- Deletes financial records, while preserving sign-in accounts and admin roles.
-- Keep this OUT of migrations so future deployments do not erase new budgets.
begin;
delete from public.household_budgets;
delete from public.user_budgets;
revoke all on public.household_budgets from anon, authenticated;
alter policy "Household owner can read budget" on public.household_budgets to authenticated using ((select auth.uid()) = owner_id);
alter policy "Household owner can insert budget" on public.household_budgets to authenticated with check ((select auth.uid()) = owner_id);
alter policy "Household owner can update budget" on public.household_budgets to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
alter policy "Household owner can delete budget" on public.household_budgets to authenticated using ((select auth.uid()) = owner_id);
commit;
