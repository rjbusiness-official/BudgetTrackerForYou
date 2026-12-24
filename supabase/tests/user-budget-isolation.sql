-- Transactional integration test. Nothing survives the final ROLLBACK.
begin;
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'isolation-a@example.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'isolation-b@example.invalid');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"user"}}', true);
insert into public.user_budgets (owner_id, budget_state) values ('10000000-0000-4000-8000-000000000001', '{"test":"a"}');
do $$
begin
  begin
    insert into public.user_budgets (owner_id, budget_state) values ('10000000-0000-4000-8000-000000000002', '{}');
    raise exception 'FAIL: cross-account insert was permitted';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.user_budgets set owner_id = '10000000-0000-4000-8000-000000000002';
    raise exception 'FAIL: ownership reassignment was permitted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"user"}}', true);
do $$ begin
  if exists (select 1 from public.user_budgets) then raise exception 'FAIL: another account can read user A'; end if;
  update public.user_budgets set budget_state = '{}';
  if found then raise exception 'FAIL: another account can update user A'; end if;
  delete from public.user_budgets;
  if found then raise exception 'FAIL: another account can delete user A'; end if;
end; $$;
insert into public.user_budgets (owner_id, budget_state) values ('10000000-0000-4000-8000-000000000002', '{"test":"b"}');

-- The admin role also cannot read anyone else's budget.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"admin"}}', true);
do $$ begin
  if (select count(*) from public.user_budgets) <> 1 then raise exception 'FAIL: admin can read another budget'; end if;
end; $$;

-- Editable user_metadata cannot grant application access.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{},"user_metadata":{"role":"admin"}}', true);
do $$ begin
  if exists (select 1 from public.user_budgets) then raise exception 'FAIL: user_metadata grants access'; end if;
end; $$;
reset role;
rollback;
