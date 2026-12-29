-- Directory visibility regression (task: members cannot see each other's profiles).
-- Verifies the rules behind the members page "Show all genders" toggle:
--   * no gender param = all genders, subject to the existing visibility rules
--   * incomplete / suspended / admin-role / hidden profiles stay excluded
--   * a complete admin-managed profile needs no photo (full-profile creation path)
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000031', 'vis-male@zoujj.test'),
  ('00000000-0000-0000-0000-000000000032', 'vis-female@zoujj.test'),
  ('00000000-0000-0000-0000-000000000033', 'vis-admin@zoujj.test'),
  ('00000000-0000-0000-0000-000000000034', 'vis-suspended@zoujj.test'),
  ('00000000-0000-0000-0000-000000000035', 'vis-hidden@zoujj.test'),
  ('00000000-0000-0000-0000-000000000036', 'vis-incomplete@zoujj.test'),
  ('00000000-0000-0000-0000-000000000037', 'vis-managed@zoujj.test');

insert into public.profile_photos(user_id, url, is_primary, moderation) values
  ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031/p1', true, 'approved'),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000032/p1', true, 'approved'),
  ('00000000-0000-0000-0000-000000000033', '00000000-0000-0000-0000-000000000033/p1', true, 'approved'),
  ('00000000-0000-0000-0000-000000000034', '00000000-0000-0000-0000-000000000034/p1', true, 'approved'),
  ('00000000-0000-0000-0000-000000000035', '00000000-0000-0000-0000-000000000035/p1', true, 'approved');

update public.profiles set
  full_name = 'Visible Male', date_of_birth = '1994-01-01', gender = 'male',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Engineer', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03000000031', email = 'vis-male@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000031';

update public.profiles set
  full_name = 'Visible Female', date_of_birth = '1996-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03000000032', email = 'vis-female@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000032';

update public.profiles set
  full_name = 'Admin Account', date_of_birth = '1990-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Engineer', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03000000033', email = 'vis-admin@zoujj.test', role = 'admin', is_visible = true
where id = '00000000-0000-0000-0000-000000000033';

update public.profiles set
  full_name = 'Suspended Female', date_of_birth = '1996-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03000000034', email = 'vis-suspended@zoujj.test', status = 'suspended', is_visible = true
where id = '00000000-0000-0000-0000-000000000034';

update public.profiles set
  full_name = 'Hidden Female', date_of_birth = '1996-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03000000035', email = 'vis-hidden@zoujj.test', is_visible = false
where id = '00000000-0000-0000-0000-000000000035';

-- Incomplete: core demographics only, no city/education/profession/photo.
update public.profiles set
  full_name = 'Incomplete Female', date_of_birth = '1996-01-01', gender = 'female',
  email = 'vis-incomplete@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000036';

-- Admin-managed "full profile" without a photo: must still be complete + listed.
update public.profiles set
  full_name = 'Managed Female', date_of_birth = '1996-01-01', gender = 'female',
  marital_status = 'Never Married', religion = 'Islam', profession = 'Doctor',
  education = 'Bachelor', country = 'Pakistan', area = 'Gulberg',
  package_tier = 'royal_100k', is_admin_managed = true, is_profile_locked = true, is_visible = true
where id = '00000000-0000-0000-0000-000000000037';

do $$ begin
  if not (select is_complete from public.profiles where id = '00000000-0000-0000-0000-000000000037') then
    raise exception 'admin-managed full profile should be complete without a photo';
  end if;
  if (select is_complete from public.profiles where id = '00000000-0000-0000-0000-000000000036') then
    raise exception 'incomplete profile was marked complete';
  end if;
end $$;

create function pg_temp.vis_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

set role authenticated;
select pg_temp.vis_as('00000000-0000-0000-0000-000000000031');
do $$
declare
  female_id uuid := '00000000-0000-0000-0000-000000000032';
  admin_id uuid := '00000000-0000-0000-0000-000000000033';
  suspended_id uuid := '00000000-0000-0000-0000-000000000034';
  hidden_id uuid := '00000000-0000-0000-0000-000000000035';
  incomplete_id uuid := '00000000-0000-0000-0000-000000000036';
  managed_id uuid := '00000000-0000-0000-0000-000000000037';
begin
  -- Default page (opposite-gender filter applied by the UI) shows the female profile.
  if not exists (select 1 from public.directory_page(p_gender => 'female') where id = female_id) then
    raise exception 'female profile missing from default opposite-gender view';
  end if;

  -- "Show all genders" = no gender param: both genders appear.
  if not exists (select 1 from public.directory_page() where id = female_id) then
    raise exception 'female profile missing from all-genders view';
  end if;
  if not exists (select 1 from public.directory_page() where id = managed_id) then
    raise exception 'complete managed profile missing from all-genders view';
  end if;

  -- Role / status / completeness / visibility rules still apply.
  if exists (select 1 from public.directory_page() where id = admin_id) then
    raise exception 'admin-role profile leaked into directory';
  end if;
  if exists (select 1 from public.directory_page() where id = suspended_id) then
    raise exception 'suspended profile leaked into directory';
  end if;
  if exists (select 1 from public.directory_page() where id = hidden_id) then
    raise exception 'hidden profile leaked into directory';
  end if;
  if exists (select 1 from public.directory_page() where id = incomplete_id) then
    raise exception 'incomplete profile leaked into directory';
  end if;
end $$;

-- Incomplete members are still gated from the directory entirely.
select pg_temp.vis_as('00000000-0000-0000-0000-000000000036');
do $$ begin
  begin
    perform * from public.directory_page();
    raise exception 'incomplete viewer should be gated';
  exception when others then
    if sqlerrm <> 'profile incomplete' then raise; end if;
  end;
end $$;
reset role;

select 'M13 directory visibility tests passed';
