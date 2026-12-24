-- Target ONLY BudgetTrackerForYou (ntvaylvjqeculcgdsanw).
-- Create the Auth user first, using the dashboard or the trusted Auth Admin API.
do $$
begin
  if not exists (select 1 from auth.users where lower(email) = 'rj.business0416@gmail.com') then
    raise exception 'Create rj.business0416@gmail.com in Authentication > Users first.';
  end if;
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
  where lower(email) = 'rj.business0416@gmail.com';
end;
$$;
