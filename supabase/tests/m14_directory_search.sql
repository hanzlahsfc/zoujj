-- Directory search must match only visible, privacy-safe profile fields.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000041', 'search-viewer@zoujj.test'),
  ('00000000-0000-0000-0000-000000000042', 'search-doctor@zoujj.test'),
  ('00000000-0000-0000-0000-000000000043', 'search-hidden@zoujj.test');

insert into public.profile_photos(user_id, url, is_primary, moderation) values
  ('00000000-0000-0000-0000-000000000041', 'search/viewer', true, 'approved'),
  ('00000000-0000-0000-0000-000000000042', 'search/doctor', true, 'approved'),
  ('00000000-0000-0000-0000-000000000043', 'search/hidden', true, 'approved');

update public.profiles set
  full_name = 'Search Viewer', date_of_birth = '1990-01-01', gender = 'male',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Engineer', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03000000041', email = 'search-viewer@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000041';

update public.profiles set
  full_name = 'Amina Khan', date_of_birth = '1995-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Sindh',
  home_city = 'Karachi', city = 'Karachi', area = 'Clifton', house = 'Own',
  mobile = '03000000042', email = 'search-doctor@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000042';

update public.profiles set
  full_name = 'Hidden Doctor', date_of_birth = '1995-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Sindh',
  home_city = 'Karachi', city = 'Karachi', area = 'Clifton', house = 'Own',
  mobile = '03000000043', email = 'search-hidden@zoujj.test', is_visible = false
where id = '00000000-0000-0000-0000-000000000043';

create function pg_temp.search_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

set role authenticated;
select pg_temp.search_as('00000000-0000-0000-0000-000000000041');
do $$
declare
  masked text;
begin
  select display_name into masked
  from public.directory_page()
  where id = '00000000-0000-0000-0000-000000000042';

  if masked is null then raise exception 'visible search fixture is missing'; end if;
  if (select count(*) from public.directory_page(p_search => masked)) <> 1 then
    raise exception 'masked display-name search failed';
  end if;
  if (select count(*) from public.directory_page(p_search => 'karachi')) <> 1 then
    raise exception 'city search leaked or missed a profile';
  end if;
  if (select count(*) from public.directory_page(p_search => 'doctor')) <> 1 then
    raise exception 'profession search leaked or missed a profile';
  end if;
  if (select count(*) from public.directory_page(p_search => 'Amina Khan')) <> 0 then
    raise exception 'search matched an unmasked full name';
  end if;
  if (select count(*) from public.directory_page(p_search => 'not-a-match')) <> 0 then
    raise exception 'unmatched search should return no profiles';
  end if;
end $$;
reset role;

select 'M14 directory search tests passed';
