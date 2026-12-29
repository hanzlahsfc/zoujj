-- PGlite tests for migration 042 (admin attribution, staff codes, managed photo upload, paid tiers).
--
-- Covers:
-- 1. created_by recorded on managed attribution
-- 2. staff codes unique / auto-generated ZJ-ADM-####
-- 3. non-admins cannot read admin_identities or managed_profile_attribution
-- 4. admin can insert photo row for non-exempt managed profile; exempt still blocked
-- 5. only paid tiers accepted when enabling admin-managed
-- 6. members cannot execute next_admin_staff_code (permission denied)
-- 7. admin A cannot directly update admin B's name/mobile (own-row RLS only)

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000051', 'admin51@zoujj.test'),
  ('00000000-0000-0000-0000-000000000052', 'admin52@zoujj.test'),
  ('00000000-0000-0000-0000-000000000053', 'member53@zoujj.test'),
  ('00000000-0000-0000-0000-000000000054', 'managed54@zoujj.test'),
  ('00000000-0000-0000-0000-000000000055', 'exempt55@zoujj.test');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

update public.profiles set
  role = 'admin',
  full_name = 'Lead Advisor',
  status = 'active'
where id = '00000000-0000-0000-0000-000000000051';

update public.profiles set
  role = 'admin',
  full_name = 'Regional Advisor',
  status = 'active'
where id = '00000000-0000-0000-0000-000000000052';

update public.profiles set
  full_name = 'Ordinary Member',
  date_of_birth = '1996-01-15',
  gender = 'male',
  relationship = 'Myself',
  marital_status = 'Never Married / Single (غیر شادی شدہ)',
  religion = 'Islam',
  sect = 'Sunni - Deobandi (سنی - دیوبندی)',
  education = 'Bachelors',
  profession = 'Engineer',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'DHA',
  house = 'Own',
  mobile = '03001111053',
  email = 'member53@zoujj.test',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000053';

-- ---------- 1–2. Staff codes + attribution ----------
do $$
declare
  a1 public.admin_identities;
  a2 public.admin_identities;
begin
  perform set_config('zoujj.trusted', 'on', true);
  a1 := public.admin_ensure_identity('00000000-0000-0000-0000-000000000051');
  a2 := public.admin_ensure_identity('00000000-0000-0000-0000-000000000052');
  perform set_config('zoujj.trusted', 'off', true);

  if a1.staff_code is null or a1.staff_code !~ '^ZJ-ADM-[0-9]{4,}$' then
    raise exception 'admin1 staff code missing/invalid: %', a1.staff_code;
  end if;
  if a2.staff_code is null or a2.staff_code = a1.staff_code then
    raise exception 'staff codes must be unique across admins';
  end if;
  if a1.display_name is distinct from 'Lead Advisor' then
    raise exception 'display name should seed from full_name';
  end if;
end $$;

-- Simulate managed creation attribution as admin51
do $$
begin
  perform pg_temp.act_as('00000000-0000-0000-0000-000000000051');
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set
    full_name = 'Managed Client',
    date_of_birth = '1990-05-01',
    gender = 'female',
    relationship = 'Myself',
    marital_status = 'Never Married / Single (غیر شادی شدہ)',
    religion = 'Islam',
    sect = 'Sunni - Barelvi (سنی - بریلوی)',
    education = 'Masters',
    profession = 'Doctor / Healthcare Professional',
    country = 'Pakistan',
    province = 'Punjab',
    home_city = 'Lahore',
    city = 'Lahore',
    area = 'Gulberg',
    house = 'Own',
    package_tier = 'royal_100k',
    is_admin_managed = true,
    is_profile_locked = true,
    is_visible = false
  where id = '00000000-0000-0000-0000-000000000054';
  perform set_config('zoujj.trusted', 'off', true);
  perform public.admin_record_managed_attribution('00000000-0000-0000-0000-000000000054', true);
end $$;

do $$ begin
  if not exists (
    select 1 from public.managed_profile_attribution
    where user_id = '00000000-0000-0000-0000-000000000054'
      and created_by = '00000000-0000-0000-0000-000000000051'
  ) then
    raise exception 'created_by must be recorded on managed creation';
  end if;
end $$;

-- ---------- 3. Non-admins cannot read identity / attribution ----------
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000053');
do $$
declare
  n int;
begin
  select count(*) into n from public.admin_identities;
  if n <> 0 then
    raise exception 'non-admin must not read admin_identities (got %)', n;
  end if;
  select count(*) into n from public.managed_profile_attribution;
  if n <> 0 then
    raise exception 'non-admin must not read managed_profile_attribution (got %)', n;
  end if;
end $$;

-- Admin can read
select pg_temp.act_as('00000000-0000-0000-0000-000000000051');
do $$
declare
  n int;
begin
  select count(*) into n from public.admin_identities;
  if n < 2 then
    raise exception 'admin should read admin_identities';
  end if;
  select count(*) into n from public.managed_profile_attribution
  where user_id = '00000000-0000-0000-0000-000000000054';
  if n <> 1 then
    raise exception 'admin should read attribution row';
  end if;
end $$;
reset role;

-- ---------- 4. Admin photo for non-exempt managed; exempt blocked ----------
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000051');
do $$
begin
  insert into public.profile_photos(user_id, url, is_primary, moderation)
  values (
    '00000000-0000-0000-0000-000000000054',
    '00000000-0000-0000-0000-000000000054/admin-up',
    true,
    'pending'
  );
end $$;
reset role;

do $$ begin
  if not exists (
    select 1 from public.profile_photos
    where user_id = '00000000-0000-0000-0000-000000000054'
      and url = '00000000-0000-0000-0000-000000000054/admin-up'
  ) then
    raise exception 'admin should upload photo for non-exempt managed profile';
  end if;
end $$;

do $$ begin
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set
    full_name = 'Exempt Managed',
    date_of_birth = '1988-02-02',
    gender = 'male',
    relationship = 'Myself',
    marital_status = 'Never Married / Single (غیر شادی شدہ)',
    religion = 'Islam',
    sect = 'Sunni - Deobandi (سنی - دیوبندی)',
    education = 'Bachelors',
    profession = 'Armed Forces / Law Enforcement',
    country = 'Pakistan',
    province = 'Punjab',
    home_city = 'Rawalpindi',
    city = 'Rawalpindi',
    area = 'Cantt',
    house = 'Own',
    package_tier = 'platinum_50k',
    is_admin_managed = true,
    is_profile_locked = true
  where id = '00000000-0000-0000-0000-000000000055';
  perform set_config('zoujj.trusted', 'off', true);
end $$;

set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000051');
do $$
begin
  begin
    insert into public.profile_photos(user_id, url, is_primary, moderation)
    values (
      '00000000-0000-0000-0000-000000000055',
      '00000000-0000-0000-0000-000000000055/blocked',
      true,
      'pending'
    );
    raise exception 'admin must NOT insert photo for photo-exempt managed profession';
  exception
    when insufficient_privilege then
      if sqlerrm not like 'PHOTO_EXEMPT:%' then
        raise exception 'expected PHOTO_EXEMPT, got %', sqlerrm;
      end if;
  end;
end $$;
reset role;

-- ---------- 5. Only paid tiers for managed ----------
do $$
begin
  begin
    perform public.assert_managed_paid_tier('free');
    raise exception 'free must be rejected for managed';
  exception
    when others then
      if sqlerrm not like 'MANAGED_TIER:%' then
        raise exception 'expected MANAGED_TIER for free, got %', sqlerrm;
      end if;
  end;
  begin
    perform public.assert_managed_paid_tier('diy');
    raise exception 'diy must be rejected for managed';
  exception
    when others then
      if sqlerrm not like 'MANAGED_TIER:%' then
        raise exception 'expected MANAGED_TIER for diy, got %', sqlerrm;
      end if;
  end;
  perform public.assert_managed_paid_tier('gold_25k');
  perform public.assert_managed_paid_tier('platinum_50k');
  perform public.assert_managed_paid_tier('royal_100k');
end $$;

set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000051');
do $$
begin
  begin
    perform public.admin_set_member_tier_and_flags(
      '00000000-0000-0000-0000-000000000053',
      'free',
      true,
      true,
      false
    );
    raise exception 'enabling managed with free tier must fail';
  exception
    when others then
      if sqlerrm not like 'MANAGED_TIER:%' then
        raise exception 'expected MANAGED_TIER on set_tier_flags, got %', sqlerrm;
      end if;
  end;
end $$;
reset role;

-- ---------- 6. Members cannot call next_admin_staff_code ----------
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000053');
do $$
begin
  begin
    perform public.next_admin_staff_code();
    raise exception 'member must not execute next_admin_staff_code';
  exception
    when insufficient_privilege then
      null; -- permission denied (expected)
    when others then
      -- Some PG builds surface revoke as 42501 with different SQLSTATE mapping
      if sqlerrm not ilike '%permission denied%' and sqlstate <> '42501' then
        raise exception 'expected permission denied for next_admin_staff_code, got % (%)', sqlerrm, sqlstate;
      end if;
  end;
end $$;
reset role;

-- ---------- 7. Admin A cannot update admin B's name/mobile directly ----------
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000051');
do $$
declare
  v_name text;
  v_mobile text;
  n int;
begin
  select display_name, mobile into v_name, v_mobile
  from public.admin_identities
  where user_id = '00000000-0000-0000-0000-000000000052';

  update public.admin_identities
  set display_name = 'Hacked By A', mobile = '03009999999'
  where user_id = '00000000-0000-0000-0000-000000000052';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'admin A must not update admin B identity via direct UPDATE (row_count=%)', n;
  end if;
end $$;
reset role;

-- Confirm B's row unchanged (as table owner / outside RLS)
do $$
declare
  v_name text;
  v_mobile text;
begin
  select display_name, mobile into v_name, v_mobile
  from public.admin_identities
  where user_id = '00000000-0000-0000-0000-000000000052';
  if v_name is distinct from 'Regional Advisor' then
    raise exception 'admin B display_name was changed (got %)', v_name;
  end if;
  if v_mobile is not null then
    raise exception 'admin B mobile was changed (got %)', v_mobile;
  end if;
end $$;
