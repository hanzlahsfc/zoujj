-- Profile code age stays aligned with the member's current age.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000071', 'age-viewer@zoujj.test'),
  ('00000000-0000-0000-0000-000000000072', 'age-candidate@zoujj.test');

insert into public.profile_photos(user_id, url, is_primary, moderation) values
  ('00000000-0000-0000-0000-000000000071', 'age/viewer', true, 'approved'),
  ('00000000-0000-0000-0000-000000000072', 'age/candidate', true, 'approved');

update public.profiles set
  full_name = 'Age Viewer', date_of_birth = (current_date - interval '33 years')::date, gender = 'male',
  relationship = 'Myself', marital_status = 'First Marriage', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Engineer', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03000000071', email = 'age-viewer@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000071';

update public.profiles set
  full_name = 'Age Candidate', date_of_birth = (current_date - interval '30 years')::date, gender = 'female',
  relationship = 'Myself', marital_status = 'First Marriage', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03000000072', email = 'age-candidate@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000072';

-- A birthday (date_of_birth moved one year earlier) updates only the age segment.
do $$
declare
  before_code text;
  after_code text;
  suffix text;
begin
  select profile_code into before_code from public.profiles where id = '00000000-0000-0000-0000-000000000072';
  if before_code !~ '^LHR-F30-1-[0-9]{5}$' then
    raise exception 'expected an age-30 initial code, got: %', coalesce(before_code, 'null');
  end if;
  suffix := split_part(before_code, '-', 4);

  update public.profiles
  set date_of_birth = (current_date - interval '31 years')::date
  where id = '00000000-0000-0000-0000-000000000072';

  select profile_code into after_code from public.profiles where id = '00000000-0000-0000-0000-000000000072';
  if after_code <> 'LHR-F31-1-' || suffix then
    raise exception 'age segment did not update: % -> %', before_code, after_code;
  end if;
end $$;

-- Simulate a code that went stale after the last refresh.
do $$
declare
  suffix text;
begin
  select split_part(profile_code, '-', 4) into suffix
  from public.profiles where id = '00000000-0000-0000-0000-000000000072';
  alter table public.profiles disable trigger profiles_set_code;
  update public.profiles
  set profile_code = 'LHR-F30-1-' || suffix
  where id = '00000000-0000-0000-0000-000000000072';
  alter table public.profiles enable trigger profiles_set_code;
end $$;

-- The directory returns the current age segment even if the stored row is stale.
create function pg_temp.age_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

set role authenticated;
select pg_temp.age_as('00000000-0000-0000-0000-000000000071');
do $$
declare
  candidate_age int;
  candidate_code text;
begin
  select age, profile_code into candidate_age, candidate_code
  from public.directory_page()
  where id = '00000000-0000-0000-0000-000000000072';
  if candidate_age <> 31 then
    raise exception 'directory age is wrong: %', candidate_age;
  end if;
  if candidate_code is null or candidate_code !~ '^LHR-F31-1-[0-9]{5}$' then
    raise exception 'directory did not return the current-age code: %', coalesce(candidate_code, 'null');
  end if;
  if (select count(*) from public.directory_page(p_search => candidate_code)) <> 1 then
    raise exception 'search by current-age profile code failed';
  end if;
end $$;
reset role;

-- The scheduled refresh writes the corrected age back to the table.
do $$
declare
  changed int;
  stored text;
begin
  changed := public.refresh_profile_code_ages();
  if changed <> 1 then
    raise exception 'expected 1 stale code to refresh, got %', changed;
  end if;
  select profile_code into stored from public.profiles where id = '00000000-0000-0000-0000-000000000072';
  if stored is null or stored !~ '^LHR-F31-1-[0-9]{5}$' then
    raise exception 'stored code was not refreshed: %', coalesce(stored, 'null');
  end if;
end $$;

select 'M17 profile code age sync tests passed';
