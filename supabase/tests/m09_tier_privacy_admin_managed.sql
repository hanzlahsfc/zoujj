-- Comprehensive PGlite tests for 037 + 038 + 039 (package tiers, name privacy,
-- same-tier requests, pending_admin queue, admin-managed shortlist + lock hardenings).
--
-- Covers:
-- 1. masked_name format: initials of every name part ("ahmed raza khan" -> "A.R.K")
-- 2. Same-tier allow + lower→higher TIER_UPGRADE_REQUIRED
-- 3. Big-package self-send blocked; admin_create queues pending_admin; admin approve delivers
-- 4. Admin create: opposite gender + sender Q&A required; cross-tier fail
-- 5. Admin-managed presentation shortlist: directory/profile only shortlisted; note hidden
-- 6. Photo lock: managed client cannot insert/delete own photos
-- 7. Managed Auth email rewritten to @managed.zoujj.internal; contact admin-only
-- 8. suppress_managed_auth_email is service_role/postgres only (not anon/authenticated)
-- 9. Existing matchmaking Q&A + WhatsApp consent still works for free pair
-- 10. Live package names (25k / 50k / Platinum 100k — Lahore Only)

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000021', 'free-a@zoujj.test'),
  ('00000000-0000-0000-0000-000000000022', 'free-b@zoujj.test'),
  ('00000000-0000-0000-0000-000000000023', 'gold-a@zoujj.test'),
  ('00000000-0000-0000-0000-000000000024', 'gold-b@zoujj.test'),
  ('00000000-0000-0000-0000-000000000025', 'managed@zoujj.test'),
  ('00000000-0000-0000-0000-000000000026', 'shortlist@zoujj.test'),
  ('00000000-0000-0000-0000-000000000027', 'admin@zoujj.test'),
  ('00000000-0000-0000-0000-000000000029', 'gold-c@zoujj.test');

do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation) values
    ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000022/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000023', '00000000-0000-0000-0000-000000000023/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-000000000024/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000025', '00000000-0000-0000-0000-000000000025/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000026', '00000000-0000-0000-0000-000000000026/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000027', '00000000-0000-0000-0000-000000000027/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000029', '00000000-0000-0000-0000-000000000029/p1', true, 'approved');
  perform set_config('zoujj.trusted', 'off', true);
end $$;

-- Complete free male/female pair
update public.profiles set
  full_name = 'Ahmed Raza Khan',
  date_of_birth = '1995-04-10',
  gender = 'male',
  relationship = 'Myself',
  marital_status = 'Never Married',
  religion = 'Islam',
  sect = 'Sunni',
  education = 'Master''s',
  profession = 'Software Engineer',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'DHA Phase 5',
  house = 'Own',
  mobile = '03001111121',
  email = 'free-a@zoujj.test',
  package_tier = 'free',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000021';

update public.profiles set
  full_name = 'Kiran Fatima',
  date_of_birth = '1998-08-15',
  gender = 'female',
  relationship = 'Myself',
  marital_status = 'Never Married',
  religion = 'Islam',
  sect = 'Sunni',
  education = 'Bachelor''s',
  profession = 'Doctor',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'Gulberg',
  house = 'Own',
  mobile = '03002222221',
  email = 'free-b@zoujj.test',
  package_tier = 'free',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000022';

-- Gold 25k same-tier members
update public.profiles set
  full_name = 'Hamza Gold',
  date_of_birth = '1994-02-20',
  gender = 'male',
  relationship = 'Myself',
  marital_status = 'Never Married',
  religion = 'Islam',
  sect = 'Sunni',
  education = 'Bachelor''s',
  profession = 'Banker',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'Model Town',
  house = 'Own',
  mobile = '03003333321',
  email = 'gold-a@zoujj.test',
  package_tier = 'gold_25k',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000023';

update public.profiles set
  full_name = 'Ayesha Gold',
  date_of_birth = '1997-06-01',
  gender = 'female',
  relationship = 'Myself',
  marital_status = 'Never Married',
  religion = 'Islam',
  sect = 'Sunni',
  education = 'Master''s',
  profession = 'Teacher',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'Johar Town',
  house = 'Own',
  mobile = '03004444421',
  email = 'gold-b@zoujj.test',
  package_tier = 'gold_25k',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000024';

update public.profiles set
  full_name = 'Nadia Gold',
  date_of_birth = '1999-09-09',
  gender = 'female',
  relationship = 'Myself',
  marital_status = 'Never Married',
  religion = 'Islam',
  sect = 'Sunni',
  education = 'Bachelor''s',
  profession = 'Doctor',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'Canal Road',
  house = 'Own',
  mobile = '03009999921',
  email = 'gold-c@zoujj.test',
  package_tier = 'gold_25k',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000029';

-- Admin-managed royal client + shortlist candidate (diy)
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set
    full_name = 'Executive Client',
    date_of_birth = '1990-01-01',
    gender = 'male',
    relationship = 'Myself',
    marital_status = 'Never Married',
    religion = 'Islam',
    sect = 'Sunni',
    education = 'Master''s',
    profession = 'Business Owner',
    country = 'Pakistan',
    province = 'Punjab',
    home_city = 'Lahore',
    city = 'Lahore',
    area = 'Cantt',
    house = 'Own',
    mobile = '03005555521',
    email = 'managed@zoujj.test',
    package_tier = 'royal_100k',
    is_admin_managed = true,
    is_profile_locked = true,
    is_visible = false,
    email_2fa = false
  where id = '00000000-0000-0000-0000-000000000025';

  update public.profiles set
    full_name = 'Sara Shortlist',
    date_of_birth = '1996-03-12',
    gender = 'female',
    relationship = 'Myself',
    marital_status = 'Never Married',
    religion = 'Islam',
    sect = 'Sunni',
    education = 'Bachelor''s',
    profession = 'Engineer',
    country = 'Pakistan',
    province = 'Punjab',
    home_city = 'Lahore',
    city = 'Lahore',
    area = 'Bahria Town',
    house = 'Own',
    mobile = '03006666621',
    email = 'shortlist@zoujj.test',
    package_tier = 'diy',
    is_visible = true
  where id = '00000000-0000-0000-0000-000000000026';

  update public.profiles set
    full_name = 'Admin User',
    role = 'admin',
    date_of_birth = '1988-01-01',
    gender = 'male',
    relationship = 'Myself',
    marital_status = 'Never Married',
    religion = 'Islam',
    sect = 'Sunni',
    education = 'Master''s',
    profession = 'Engineer',
    country = 'Pakistan',
    province = 'Punjab',
    home_city = 'Lahore',
    city = 'Lahore',
    area = 'DHA',
    house = 'Own',
    mobile = '03007777721',
    email = 'admin@zoujj.test',
    package_tier = 'free',
    is_visible = false
  where id = '00000000-0000-0000-0000-000000000027';
  perform set_config('zoujj.trusted', 'off', true);
end $$;

-- Apply managed Auth identity normalization after seeding (same helper as migration 039)
select public.normalize_managed_auth_identities();

do $$ begin
  if (select count(*) from public.profiles where is_complete) < 7 then
    raise exception 'expected at least 7 complete profiles, got %',
      (select count(*) from public.profiles where is_complete);
  end if;
end $$;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

-- ---------- 1. Name privacy format + Title-Case ----------
do $$ begin
  if public.masked_name('Ahmed Raza') <> 'A.R' then
    raise exception 'masked_name failed for Ahmed Raza: %', public.masked_name('Ahmed Raza');
  end if;
  if public.masked_name('Kiran Fatima') <> 'K.F' then
    raise exception 'masked_name failed for Kiran Fatima: %', public.masked_name('Kiran Fatima');
  end if;
  if public.masked_name('Ahmed Raza Khan') <> 'A.R.K' then
    raise exception 'masked_name failed for three-part name: %', public.masked_name('Ahmed Raza Khan');
  end if;
  if public.masked_name('ahmed raza khan') <> 'A.R.K' then
    raise exception 'masked_name must uppercase initials of lowercase input, got %', public.masked_name('ahmed raza khan');
  end if;
  if public.masked_name('ayesha') <> 'A' then
    raise exception 'single-word name must show first initial, got %', public.masked_name('ayesha');
  end if;
end $$;

-- Answer all gender Q&A for free pair + gold male sender (admin send-on-behalf requires sender Q&A)
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000021');
do $$
declare r record;
begin
  select * into r from public.save_qa_answer(101::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(102::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(103::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000022');
do $$
declare r record;
begin
  select * into r from public.save_qa_answer(201::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(202::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(203::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000023'); -- gold male
do $$
declare r record;
begin
  select * into r from public.save_qa_answer(101::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(102::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(103::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
end $$;

-- ---------- 2. Same-tier free request allowed; upgrade required for free→gold ----------
-- M07: DIY sends spend 1 contact credit
reset role;
do $$ begin
  perform public.adjust_contact_credits(
    '00000000-0000-0000-0000-000000000021', 5, 'admin'::public.point_source, 'admin_adjust', null, null, null
  );
end $$;
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000021');
do $$
declare rid uuid;
begin
  rid := public.send_contact_request('00000000-0000-0000-0000-000000000022');
  if rid is null then raise exception 'same-tier free request should succeed'; end if;
  if (select status::text from public.contact_requests where id = rid) <> 'pending' then
    raise exception 'free→free should be pending, not queued';
  end if;
  perform set_config('test.free_req', rid::text, false);

  begin
    perform public.send_contact_request('00000000-0000-0000-0000-000000000024');
    raise exception 'free→gold should have raised TIER_UPGRADE_REQUIRED';
  exception when others then
    if sqlerrm not like '%TIER_UPGRADE_REQUIRED%' then raise; end if;
  end;
end $$;

-- Directory/profile mask other names for free member
do $$ begin
  if (select display_name from public.member_profile('00000000-0000-0000-0000-000000000022')) <> 'K.F' then
    raise exception 'member_profile should mask as K.F, got %',
      (select display_name from public.member_profile('00000000-0000-0000-0000-000000000022'));
  end if;
  if (select full_name from public.member_profile('00000000-0000-0000-0000-000000000022')) is not null then
    raise exception 'full_name must not be sent to other members';
  end if;
  if not exists (
    select 1 from public.directory_page() where id = '00000000-0000-0000-0000-000000000022' and display_name = 'K.F'
  ) then
    raise exception 'directory_page should show K.F';
  end if;
end $$;

-- ---------- 3. Big-package self-send blocked; admin queues pending_admin; approve delivers ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000023');
do $$ begin
  begin
    perform public.send_contact_request('00000000-0000-0000-0000-000000000024');
    raise exception 'gold sender should be blocked with BIG_PACKAGE_ADMIN_ONLY';
  exception when others then
    if sqlerrm not like '%BIG_PACKAGE_ADMIN_ONLY%' then raise; end if;
  end;
end $$;

-- Admin creates gold→gold as pending_admin (deliver_now = false)
select pg_temp.act_as('00000000-0000-0000-0000-000000000027');
do $$
declare rid uuid;
begin
  rid := public.admin_create_contact_request(
    '00000000-0000-0000-0000-000000000023',
    '00000000-0000-0000-0000-000000000024',
    false
  );
  perform set_config('test.gold_req', rid::text, false);
  if (select status::text from public.contact_requests where id = rid) <> 'pending_admin' then
    raise exception 'admin create without deliver_now must be pending_admin, got %',
      (select status::text from public.contact_requests where id = rid);
  end if;
end $$;

-- Recipient must NOT see pending_admin request
select pg_temp.act_as('00000000-0000-0000-0000-000000000024');
do $$ begin
  if exists (select 1 from public.my_contact_requests() where id = current_setting('test.gold_req')::uuid) then
    raise exception 'recipient saw pending_admin request before admin approval';
  end if;
end $$;

-- Sender CAN see their own pending_admin outgoing request
select pg_temp.act_as('00000000-0000-0000-0000-000000000023');
do $$ begin
  if not exists (select 1 from public.my_contact_requests() where id = current_setting('test.gold_req')::uuid) then
    raise exception 'sender should see their pending_admin outgoing request';
  end if;
end $$;

-- Admin approves -> becomes pending and visible to recipient
select pg_temp.act_as('00000000-0000-0000-0000-000000000027');
do $$ begin
  perform public.admin_review_contact_request(current_setting('test.gold_req')::uuid, true);
  if (select status::text from public.contact_requests where id = current_setting('test.gold_req')::uuid) <> 'pending' then
    raise exception 'after admin approve status should be pending';
  end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000024');
do $$ begin
  if not exists (select 1 from public.my_contact_requests() where id = current_setting('test.gold_req')::uuid) then
    raise exception 'recipient should see request after admin approval';
  end if;
end $$;

-- ---------- 4. Admin create: Q&A + opposite gender + deliver_now + cross-tier ----------
-- Same-gender admin create must fail (use a second gold male)
reset role;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000002a', 'gold-m2@zoujj.test');
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation)
  values ('00000000-0000-0000-0000-00000000002a', '00000000-0000-0000-0000-00000000002a/p1', true, 'approved');
  update public.profiles set
    full_name = 'Omar Gold',
    date_of_birth = '1992-01-01',
    gender = 'male',
    relationship = 'Myself',
    marital_status = 'Never Married',
    religion = 'Islam',
    sect = 'Sunni',
    education = 'Bachelor''s',
    profession = 'Engineer',
    country = 'Pakistan',
    province = 'Punjab',
    home_city = 'Lahore',
    city = 'Lahore',
    area = 'DHA',
    house = 'Own',
    mobile = '03001112221',
    email = 'gold-m2@zoujj.test',
    package_tier = 'gold_25k',
    is_visible = true
  where id = '00000000-0000-0000-0000-00000000002a';
  perform set_config('zoujj.trusted', 'off', true);
end $$;

set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000027');
do $$
declare rid uuid;
begin
  begin
    perform public.admin_create_contact_request(
      '00000000-0000-0000-0000-000000000023',
      '00000000-0000-0000-0000-00000000002a',
      true
    );
    raise exception 'admin same-gender create should fail';
  exception when others then
    if sqlerrm not like '%opposite gender%' then raise; end if;
  end;

  -- Gold-c female has not answered Q&A; creating with gold-c as sender must fail Q&A gate
  begin
    perform public.admin_create_contact_request(
      '00000000-0000-0000-0000-000000000029',
      '00000000-0000-0000-0000-000000000023',
      true
    );
    raise exception 'admin create without sender Q&A should fail';
  exception when others then
    if sqlerrm not like '%compatibility questions%' then raise; end if;
  end;

  rid := public.admin_create_contact_request(
    '00000000-0000-0000-0000-000000000023',
    '00000000-0000-0000-0000-000000000029',
    true
  );
  if rid is null then raise exception 'admin_create_contact_request deliver_now failed'; end if;
  if (select status::text from public.contact_requests where id = rid) <> 'pending' then
    raise exception 'admin deliver_now should create pending status';
  end if;

  begin
    perform public.admin_create_contact_request(
      '00000000-0000-0000-0000-000000000023',
      '00000000-0000-0000-0000-000000000026',
      true
    );
    raise exception 'admin cross-tier create should fail';
  exception when others then
    if sqlerrm not like '%same package tier%' and sqlerrm not like '%Cross-tier%' then raise; end if;
  end;
end $$;

-- ---------- 5. Admin-managed shortlist presentation mode ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000027');
do $$ begin
  perform public.admin_add_shortlist(
    '00000000-0000-0000-0000-000000000025',
    '00000000-0000-0000-0000-000000000026',
    'Consultant pick INTERNAL'
  );
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000025');
do $$ begin
  if exists (select 1 from public.directory_page() where id = '00000000-0000-0000-0000-000000000022') then
    raise exception 'managed account saw non-shortlisted free member in directory';
  end if;
  if not exists (select 1 from public.directory_page() where id = '00000000-0000-0000-0000-000000000026') then
    raise exception 'managed account should see shortlisted member';
  end if;
  if (select count(*) from public.member_profile('00000000-0000-0000-0000-000000000022')) <> 0 then
    raise exception 'managed account accessed non-shortlisted member_profile';
  end if;
  if (select count(*) from public.member_profile('00000000-0000-0000-0000-000000000026')) <> 1 then
    raise exception 'managed account should access shortlisted member_profile';
  end if;

  -- Managed client can see shortlist rows but NOT the internal note column
  begin
    perform (select note from public.managed_shortlists where managed_user_id = auth.uid() limit 1);
    raise exception 'managed client must not be able to SELECT shortlist.note';
  exception when insufficient_privilege then
    null;
  when undefined_column then
    null;
  end;

  if not exists (
    select 1 from public.managed_shortlists
    where managed_user_id = auth.uid()
      and candidate_id = '00000000-0000-0000-0000-000000000026'
  ) then
    raise exception 'managed client should still see shortlist membership without note';
  end if;

  -- Managed + big-package cannot self-send (shortlisted diy is also cross-tier)
  begin
    perform public.send_contact_request('00000000-0000-0000-0000-000000000026');
    raise exception 'admin-managed sender must be blocked';
  exception when others then
    if sqlerrm not like '%BIG_PACKAGE_ADMIN_ONLY%'
       and sqlerrm not like '%TIER_MISMATCH%'
       and sqlerrm not like '%TIER_UPGRADE_REQUIRED%' then
      raise;
    end if;
  end;

  -- Photo lock: managed client cannot insert/delete own photos (RLS + trigger)
  begin
    insert into public.profile_photos(user_id, url, is_primary, moderation)
    values (auth.uid(), auth.uid()::text || '/hack', false, 'pending');
    raise exception 'managed client photo INSERT must be blocked';
  exception when insufficient_privilege then
    null;
  when others then
    if sqlerrm not like '%PROFILE_LOCKED%' and sqlerrm not like '%policy%' then raise; end if;
  end;

  begin
    delete from public.profile_photos where user_id = auth.uid();
    if found then
      raise exception 'managed client photo DELETE must be blocked';
    end if;
  exception when insufficient_privilege then
    null;
  when others then
    if sqlerrm not like '%PROFILE_LOCKED%' and sqlerrm not like '%policy%' then raise; end if;
  end;
end $$;

-- Profile lock: managed client cannot update own profile
do $$ begin
  begin
    update public.profiles set city = 'Karachi' where id = '00000000-0000-0000-0000-000000000025';
    raise exception 'locked managed profile should reject self-update';
  exception when insufficient_privilege then
    null;
  when others then
    if sqlerrm not like '%PROFILE_LOCKED%' and sqlerrm not like '%cannot modify%' then raise; end if;
  end;
end $$;

-- ---------- 6/7. Managed Auth email + suppress RPC privileges ----------
reset role;
do $$
declare
  v_login text;
  v_contact text;
begin
  v_login := (select email from auth.users where id = '00000000-0000-0000-0000-000000000025');
  if v_login is distinct from public.managed_login_email_for('00000000-0000-0000-0000-000000000025') then
    raise exception 'managed Auth email must be rewritten to internal handle, got %', v_login;
  end if;
  if not public.is_managed_login_email(v_login) then
    raise exception 'managed login email domain check failed';
  end if;

  select contact_email into v_contact
  from public.managed_client_contacts
  where user_id = '00000000-0000-0000-0000-000000000025';
  if v_contact is distinct from 'managed@zoujj.test' then
    raise exception 'real contact email should move to managed_client_contacts, got %', v_contact;
  end if;
  if (select email from public.profiles where id = '00000000-0000-0000-0000-000000000025') is not null then
    raise exception 'profiles.email must be cleared for managed accounts';
  end if;

  -- postgres/service path can call suppress
  if not public.suppress_managed_auth_email(v_login, 'password_reset') then
    raise exception 'suppress_managed_auth_email should return true for managed login email';
  end if;
  if not public.suppress_managed_auth_email('managed@zoujj.test', 'password_reset') then
    raise exception 'suppress_managed_auth_email should return true for managed contact email';
  end if;
  if public.suppress_managed_auth_email('free-a@zoujj.test', 'password_reset') then
    raise exception 'suppress_managed_auth_email should return false for normal email';
  end if;
end $$;

-- authenticated must NOT be able to execute suppress_managed_auth_email
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000021');
do $$ begin
  begin
    perform public.suppress_managed_auth_email('managed@zoujj.test', 'probe');
    raise exception 'authenticated must not execute suppress_managed_auth_email';
  exception when insufficient_privilege then
    null;
  end;
end $$;
reset role;

-- ---------- 7. Matchmaking Q&A + WhatsApp consent still works (free pair) ----------
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000022');
do $$
declare rid uuid := current_setting('test.free_req')::uuid;
begin
  perform public.respond_contact_request(rid, true);
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000021');
do $$
declare
  rid uuid := current_setting('test.free_req')::uuid;
  st jsonb;
  dec record;
begin
  st := public.get_connection_matchmaking(rid);
  -- M07: full name is revealed after the request is accepted
  if st ->> 'other_name' <> 'Kiran Fatima' then
    raise exception 'accepted matchmaking should reveal other_name as Kiran Fatima, got %', st ->> 'other_name';
  end if;
  if not (st ->> 'both_answered')::boolean then
    raise exception 'both_answered should be true for free pair';
  end if;

  select * into dec from public.save_connection_decision(rid, 'exchange_whatsapp');
  if not dec.success then raise exception 'male decision failed: %', dec.error_msg; end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000022');
do $$
declare
  rid uuid := current_setting('test.free_req')::uuid;
  dec record;
begin
  select * into dec from public.save_connection_decision(rid, 'exchange_whatsapp');
  if not dec.success or not dec.mutual_whatsapp then
    raise exception 'mutual whatsapp consent failed';
  end if;
  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000021')) <> '03001111121' then
    raise exception 'mutual whatsapp did not reveal mobile';
  end if;
end $$;

-- ---------- 8. Packages table live names present (Lahore Only) ----------
reset role;
do $$ begin
  if not exists (
    select 1 from public.packages
    where type = 'managed' and price_pkr = 25000 and label = '25,000 Package — Lahore Only' and sort = 7
  ) then
    raise exception '25,000 Package — Lahore Only missing or wrong sort';
  end if;
  if not exists (
    select 1 from public.packages
    where type = 'managed' and price_pkr = 50000 and label = '50,000 Package — Lahore Only' and sort = 8
  ) then
    raise exception '50,000 Package — Lahore Only missing or wrong sort';
  end if;
  if not exists (
    select 1 from public.packages
    where type = 'managed' and price_pkr = 100000 and label = '100,000 Package — Platinum (Lahore Only)' and sort = 9
  ) then
    raise exception '100,000 Package — Platinum (Lahore Only) missing or wrong sort';
  end if;
  -- Features / note sanity (50k verification must say Lahore Only)
  if not exists (
    select 1 from public.packages
    where type = 'managed' and price_pkr = 50000
      and features::text like '%In-depth profile and family verification (Lahore Only)%'
  ) then
    raise exception '50k verification feature missing Lahore Only caveat';
  end if;
end $$;

select 'M09 tier privacy admin-managed tests passed';
