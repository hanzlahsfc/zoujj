-- Profile codes include the marriage number and directory_page returns the code.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000061', 'code-viewer@zoujj.test'),
  ('00000000-0000-0000-0000-000000000062', 'code-first@zoujj.test'),
  ('00000000-0000-0000-0000-000000000063', 'code-second@zoujj.test');

insert into public.profile_photos(user_id, url, is_primary, moderation) values
  ('00000000-0000-0000-0000-000000000061', 'code/viewer', true, 'approved'),
  ('00000000-0000-0000-0000-000000000062', 'code/first', true, 'approved'),
  ('00000000-0000-0000-0000-000000000063', 'code/second', true, 'approved');

update public.profiles set
  full_name = 'Code Viewer', date_of_birth = '1990-01-01', gender = 'male',
  relationship = 'Myself', marital_status = 'First Marriage', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Engineer', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03000000061', email = 'code-viewer@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000061';

update public.profiles set
  full_name = 'First Marriage Member', date_of_birth = '1995-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'First Marriage', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03000000062', email = 'code-first@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000062';

update public.profiles set
  full_name = 'Second Marriage Member', date_of_birth = '1985-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Second Marriage', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Sindh',
  home_city = 'Karachi', city = 'Karachi', area = 'Clifton', house = 'Own',
  mobile = '03000000063', email = 'code-second@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000063';

do $$
declare
  viewer_code text;
  first_code text;
  second_code text;
begin
  select profile_code into viewer_code from public.profiles where id = '00000000-0000-0000-0000-000000000061';
  if viewer_code !~ '^LHR-M[0-9]+-1-[0-9]{5}$' then
    raise exception 'viewer code format is wrong: %', coalesce(viewer_code, 'null');
  end if;

  select profile_code into first_code from public.profiles where id = '00000000-0000-0000-0000-000000000062';
  if first_code !~ '^LHR-F[0-9]+-1-[0-9]{5}$' then
    raise exception 'first marriage code format is wrong: %', coalesce(first_code, 'null');
  end if;

  select profile_code into second_code from public.profiles where id = '00000000-0000-0000-0000-000000000063';
  if second_code !~ '^KHI-F[0-9]+-2-[0-9]{5}$' then
    raise exception 'second marriage code format is wrong: %', coalesce(second_code, 'null');
  end if;
end $$;

-- Correcting the marital category rewrites only the marriage segment.
do $$
declare
  before_code text;
  after_code text;
  expected text;
begin
  select profile_code into before_code from public.profiles where id = '00000000-0000-0000-0000-000000000063';
  update public.profiles
  set marital_status = 'First Marriage'
  where id = '00000000-0000-0000-0000-000000000063';
  select profile_code into after_code from public.profiles where id = '00000000-0000-0000-0000-000000000063';
  expected := regexp_replace(before_code, '^([A-Z]{3}-[A-Z][0-9]+)-2-([0-9]{5})$', '\1-1-\2');
  if after_code <> expected then
    raise exception 'marriage segment rewrite failed: % -> % (expected %)', before_code, after_code, expected;
  end if;

  update public.profiles
  set marital_status = 'Second Marriage'
  where id = '00000000-0000-0000-0000-000000000063';
  select profile_code into after_code from public.profiles where id = '00000000-0000-0000-0000-000000000063';
  if after_code <> before_code then
    raise exception 'marriage segment did not restore: % vs %', after_code, before_code;
  end if;
end $$;

create function pg_temp.code_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

set role authenticated;
select pg_temp.code_as('00000000-0000-0000-0000-000000000061');
do $$
declare
  first_code text;
  second_code text;
begin
  select profile_code into first_code
  from public.directory_page()
  where id = '00000000-0000-0000-0000-000000000062';
  if first_code is null or first_code !~ '^LHR-F[0-9]+-1-[0-9]{5}$' then
    raise exception 'directory did not return the first marriage profile code: %', coalesce(first_code, 'null');
  end if;

  select profile_code into second_code
  from public.directory_page()
  where id = '00000000-0000-0000-0000-000000000063';
  if second_code is null or second_code !~ '^KHI-F[0-9]+-2-[0-9]{5}$' then
    raise exception 'directory did not return the second marriage profile code: %', coalesce(second_code, 'null');
  end if;

  if (select count(*) from public.directory_page(p_search => first_code)) <> 1 then
    raise exception 'search by new profile code failed';
  end if;
end $$;
reset role;

select 'M16 profile code marriage tests passed';
