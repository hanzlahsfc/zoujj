-- Admin member search finds profiles by profile code and general keywords.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000081', 'search-admin@zoujj.test'),
  ('00000000-0000-0000-0000-000000000082', 'search-target@zoujj.test');

update public.profiles set
  full_name = 'Search Admin', date_of_birth = '1990-01-01', gender = 'male',
  relationship = 'Myself', marital_status = 'First Marriage', religion = 'Islam', sect = 'Sunni',
  education = 'Master''s', profession = 'Admin', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03000000081', email = 'search-admin@zoujj.test', role = 'admin', is_visible = false
where id = '00000000-0000-0000-0000-000000000081';

update public.profiles set
  full_name = 'Abc', date_of_birth = (current_date - interval '27 years')::date, gender = 'female',
  relationship = 'Myself', marital_status = 'First Marriage', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Educator', caste = 'Jutt', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03000000082', email = 'search-target@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000082';

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid::text, false),
         set_config('request.jwt.claim.role', 'authenticated', false);
$$;

set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000081');

do $$
declare
  code text;
  n int;
begin
  select profile_code into code from public.profiles where id = '00000000-0000-0000-0000-000000000082';
  if code is null or code !~ '^LHR-F27-1-[0-9]{5}$' then
    raise exception 'unexpected target profile code: %', coalesce(code, 'null');
  end if;

  -- Exact profile code (and lowercase) returns the profile.
  select count(*) into n from public.admin_users(p_search => code) where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by profile code failed (expected 1, got %)', n; end if;

  select count(*) into n from public.admin_users(p_search => lower(code)) where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by lowercase profile code failed (expected 1, got %)', n; end if;

  -- Padded code still matches.
  select count(*) into n from public.admin_users(p_search => '  ' || code || '  ') where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by padded profile code failed (expected 1, got %)', n; end if;

  -- Partial code matches.
  select count(*) into n from public.admin_users(p_search => split_part(code, '-', 1) || '-' || split_part(code, '-', 2)) where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by partial profile code failed (expected 1, got %)', n; end if;

  -- General keywords: name, city, area, caste, profession, email, mobile.
  select count(*) into n from public.admin_users(p_search => 'Abc') where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by name failed'; end if;
  select count(*) into n from public.admin_users(p_search => 'Gulberg') where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by area failed'; end if;
  select count(*) into n from public.admin_users(p_search => 'Jutt') where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by caste failed'; end if;
  select count(*) into n from public.admin_users(p_search => 'Educator') where id = '00000000-0000-0000-0000-000000000082';
  if n <> 1 then raise exception 'search by profession failed'; end if;
end $$;

reset role;
select 'M18 admin member search tests passed';
