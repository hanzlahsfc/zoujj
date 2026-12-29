-- PGlite tests for migration 040 (photo-exempt professions).
--
-- Covers:
-- 1. Helper recognises Armed Forces / Law Enforcement + Aviation Professional only
-- 2. Exempt profile completes without a photo
-- 3. New photo insert blocked at DB level for exempt profession
-- 4. Leftover photos hidden from OTHER signed-in members (unconnected + connected):
--    profile_photos select, member_visible_* RPCs, storage.objects (full + blur)
-- 5. Non-exempt professions still require a photo for completeness
-- 6. Owner can still see / delete leftover photos; switching away from exempt re-requires photo

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000041', 'exempt-a@zoujj.test'),
  ('00000000-0000-0000-0000-000000000042', 'viewer-b@zoujj.test'),
  ('00000000-0000-0000-0000-000000000043', 'normal-c@zoujj.test'),
  ('00000000-0000-0000-0000-000000000044', 'aviation-d@zoujj.test');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

-- ---------- 1. Helper ----------
do $$ begin
  if not public.is_photo_exempt_profession('Armed Forces / Law Enforcement') then
    raise exception 'Armed Forces should be photo-exempt';
  end if;
  if not public.is_photo_exempt_profession('Aviation Professional') then
    raise exception 'Aviation should be photo-exempt';
  end if;
  if public.is_photo_exempt_profession('Engineer') then
    raise exception 'Engineer must not be photo-exempt';
  end if;
  if public.is_photo_exempt_profession('  Armed Forces / Law Enforcement  ') is distinct from true then
    raise exception 'helper should trim profession text';
  end if;
end $$;

-- ---------- 2. Exempt completes without photo ----------
update public.profiles set
  full_name = 'Captain Exempt',
  date_of_birth = '1992-03-10',
  gender = 'male',
  relationship = 'Myself',
  marital_status = 'Never Married / Single (غیر شادی شدہ)',
  religion = 'Islam',
  sect = 'Sunni - Deobandi (سنی - دیوبندی)',
  education = 'Bachelors',
  profession = 'Armed Forces / Law Enforcement',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'DHA Phase 5',
  house = 'Own',
  mobile = '03001111041',
  email = 'exempt-a@zoujj.test',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000041';

do $$ begin
  if not exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000041' and is_complete
  ) then
    raise exception 'exempt Armed Forces profile should complete without photo';
  end if;
  if not public.is_photo_exempt_profile('00000000-0000-0000-0000-000000000041') then
    raise exception 'is_photo_exempt_profile should be true';
  end if;
end $$;

update public.profiles set
  full_name = 'Pilot Exempt',
  date_of_birth = '1994-07-20',
  gender = 'female',
  relationship = 'Myself',
  marital_status = 'Never Married / Single (غیر شادی شدہ)',
  religion = 'Islam',
  sect = 'Sunni - Barelvi (سنی - بریلوی)',
  education = 'Bachelors',
  profession = 'Aviation Professional',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'Gulberg',
  house = 'Own',
  mobile = '03001111044',
  email = 'aviation-d@zoujj.test',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000044';

do $$ begin
  if not exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000044' and is_complete
  ) then
    raise exception 'exempt Aviation profile should complete without photo';
  end if;
end $$;

-- ---------- 3. Upload blocked at DB level ----------
do $$ begin
  begin
    insert into public.profile_photos(user_id, url, is_primary, moderation)
    values ('00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000041/blocked', true, 'approved');
    raise exception 'insert for Armed Forces should have been blocked';
  exception
    when others then
      if sqlerrm not like 'PHOTO_EXEMPT:%' then
        raise exception 'unexpected error blocking Armed Forces upload: %', sqlerrm;
      end if;
  end;

  begin
    insert into public.profile_photos(user_id, url, is_primary, moderation)
    values ('00000000-0000-0000-0000-000000000044', '00000000-0000-0000-0000-000000000044/blocked', true, 'approved');
    raise exception 'insert for Aviation should have been blocked';
  exception
    when others then
      if sqlerrm not like 'PHOTO_EXEMPT:%' then
        raise exception 'unexpected error blocking Aviation upload: %', sqlerrm;
      end if;
  end;
end $$;

-- ---------- 4. Leftover photos stay but are hidden from other members ----------
-- Seed a legacy photo with trusted (simulates pre-existing upload before profession switch).
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation)
  values (
    '00000000-0000-0000-0000-000000000041',
    '00000000-0000-0000-0000-000000000041/legacy',
    true,
    'approved'
  );
  -- Storage objects under the exempt owner's folder (full + blurred).
  insert into storage.objects (bucket_id, name) values
    ('photos', '00000000-0000-0000-0000-000000000041/legacy/medium.webp'),
    ('photos', '00000000-0000-0000-0000-000000000041/legacy/thumb.webp'),
    ('photos-blur', '00000000-0000-0000-0000-000000000041/legacy/blur.webp');
  perform set_config('zoujj.trusted', 'off', true);
end $$;

-- Complete opposite-gender viewer (needs photo — non-exempt)
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation)
  values (
    '00000000-0000-0000-0000-000000000042',
    '00000000-0000-0000-0000-000000000042/p1',
    true,
    'approved'
  );
  perform set_config('zoujj.trusted', 'off', true);
end $$;

update public.profiles set
  full_name = 'Viewer Bride',
  date_of_birth = '1996-05-15',
  gender = 'female',
  relationship = 'Myself',
  marital_status = 'Never Married / Single (غیر شادی شدہ)',
  religion = 'Islam',
  sect = 'Sunni - Deobandi (سنی - دیوبندی)',
  education = 'Masters',
  profession = 'Engineer',
  country = 'Pakistan',
  province = 'Punjab',
  home_city = 'Lahore',
  city = 'Lahore',
  area = 'Model Town',
  house = 'Own',
  mobile = '03001111042',
  email = 'viewer-b@zoujj.test',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000042';

do $$ begin
  if not exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000042' and is_complete
  ) then
    raise exception 'viewer should be complete with photo';
  end if;
end $$;

-- Helper that asserts another member cannot see exempt leftovers (photos / RPCs / storage).
create function pg_temp.assert_exempt_hidden_from_viewer(p_label text) returns void language plpgsql as $$
declare
  v_rls int;
  v_primary text;
  v_urls text[];
  v_full int;
  v_blur int;
  v_exempt boolean;
begin
  -- DEFINER must still see the target profession under RLS (own-row profiles policy).
  v_exempt := public.is_photo_exempt_profile('00000000-0000-0000-0000-000000000041');
  if not v_exempt then
    raise exception '%: is_photo_exempt_profile must be true for other viewers (SECURITY DEFINER)', p_label;
  end if;

  select count(*) into v_rls
  from public.profile_photos
  where user_id = '00000000-0000-0000-0000-000000000041';
  if v_rls <> 0 then
    raise exception '%: profile_photos RLS leaked % row(s) to other member', p_label, v_rls;
  end if;

  v_primary := public.member_visible_primary_photo_url('00000000-0000-0000-0000-000000000041');
  if v_primary is not null then
    raise exception '%: member_visible_primary_photo_url leaked %', p_label, v_primary;
  end if;

  v_urls := public.member_visible_photo_urls('00000000-0000-0000-0000-000000000041');
  if cardinality(v_urls) <> 0 then
    raise exception '%: member_visible_photo_urls leaked %', p_label, v_urls;
  end if;

  select count(*) into v_full
  from storage.objects
  where bucket_id = 'photos'
    and name like '00000000-0000-0000-0000-000000000041/%';
  if v_full <> 0 then
    raise exception '%: photos bucket leaked % object(s)', p_label, v_full;
  end if;

  select count(*) into v_blur
  from storage.objects
  where bucket_id = 'photos-blur'
    and name like '00000000-0000-0000-0000-000000000041/%';
  if v_blur <> 0 then
    raise exception '%: photos-blur bucket leaked % object(s)', p_label, v_blur;
  end if;
end $$;

-- ----- 4a. Unconnected other member -----
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000042');

do $$
declare
  v_key text;
  v_keys text[];
begin
  select photo_key into v_key
  from public.directory_page()
  where id = '00000000-0000-0000-0000-000000000041';

  if not found then
    raise exception 'exempt member missing from directory (must stay findable)';
  end if;
  if v_key is not null then
    raise exception 'directory must hide photo_key for exempt member, got %', v_key;
  end if;

  select photo_keys into v_keys
  from public.member_profile('00000000-0000-0000-0000-000000000041');
  if v_keys is null or cardinality(v_keys) <> 0 then
    raise exception 'member_profile must hide photo_keys for exempt member, got %', v_keys;
  end if;

  perform pg_temp.assert_exempt_hidden_from_viewer('unconnected');
end $$;

-- ----- 4b. Connected other member (the privacy bug that needed SECURITY DEFINER) -----
reset role;
insert into public.contact_requests (sender_id, recipient_id, status)
values (
  '00000000-0000-0000-0000-000000000041',
  '00000000-0000-0000-0000-000000000042',
  'accepted'
);

set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000042');

do $$
declare
  v_keys text[];
  v_req_key text;
begin
  if not public.is_connected(
    '00000000-0000-0000-0000-000000000042',
    '00000000-0000-0000-0000-000000000041'
  ) then
    raise exception 'test setup: viewer should be connected to exempt member';
  end if;

  perform pg_temp.assert_exempt_hidden_from_viewer('connected');

  select photo_keys into v_keys
  from public.member_profile('00000000-0000-0000-0000-000000000041');
  if v_keys is null or cardinality(v_keys) <> 0 then
    raise exception 'connected member_profile must still hide photo_keys, got %', v_keys;
  end if;

  select photo_key into v_req_key
  from public.my_contact_requests()
  where other_id = '00000000-0000-0000-0000-000000000041';
  if v_req_key is not null then
    raise exception 'my_contact_requests must hide photo_key for exempt other, got %', v_req_key;
  end if;
end $$;

-- Owner still sees leftover photos (for delete)
select pg_temp.act_as('00000000-0000-0000-0000-000000000041');
do $$
declare
  v_keys text[];
  v_rls int;
  v_storage int;
begin
  select photo_keys into v_keys
  from public.member_profile('00000000-0000-0000-0000-000000000041');
  if cardinality(v_keys) < 1 then
    raise exception 'owner must still see own leftover photo_keys';
  end if;

  select count(*) into v_rls
  from public.profile_photos
  where user_id = '00000000-0000-0000-0000-000000000041';
  if v_rls < 1 then
    raise exception 'owner RLS must allow reading own leftover photos';
  end if;

  select count(*) into v_storage
  from storage.objects
  where name like '00000000-0000-0000-0000-000000000041/%';
  if v_storage < 1 then
    raise exception 'owner must still read own storage objects';
  end if;

  delete from public.profile_photos
  where user_id = '00000000-0000-0000-0000-000000000041'
    and url = '00000000-0000-0000-0000-000000000041/legacy';

  if exists (
    select 1 from public.profile_photos
    where user_id = '00000000-0000-0000-0000-000000000041'
  ) then
    raise exception 'owner should be able to delete leftover photos';
  end if;

  -- Still complete after deleting leftover photo
  if not exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000041' and is_complete
  ) then
    raise exception 'exempt profile must remain complete after deleting leftover photo';
  end if;
end $$;

reset role;

-- ---------- 5. Non-exempt still requires a photo ----------
update public.profiles set
  full_name = 'Normal Engineer',
  date_of_birth = '1993-11-01',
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
  area = 'Johar Town',
  house = 'Own',
  mobile = '03001111043',
  email = 'normal-c@zoujj.test',
  is_visible = true
where id = '00000000-0000-0000-0000-000000000043';

do $$ begin
  if exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000043' and is_complete
  ) then
    raise exception 'non-exempt Engineer must be incomplete without photo';
  end if;
end $$;

do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation)
  values (
    '00000000-0000-0000-0000-000000000043',
    '00000000-0000-0000-0000-000000000043/p1',
    true,
    'approved'
  );
  perform set_config('zoujj.trusted', 'off', true);
end $$;

-- Touch profile so is_complete recomputes after photo insert
update public.profiles set updated_at = now()
where id = '00000000-0000-0000-0000-000000000043';

do $$ begin
  if not exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000043' and is_complete
  ) then
    raise exception 'non-exempt Engineer should complete once a primary photo exists';
  end if;
end $$;

-- Switching TO exempt hides photos without deleting them; completeness stays true
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation)
  values (
    '00000000-0000-0000-0000-000000000043',
    '00000000-0000-0000-0000-000000000043/keep',
    false,
    'approved'
  );
  insert into storage.objects (bucket_id, name) values
    ('photos', '00000000-0000-0000-0000-000000000043/p1/medium.webp'),
    ('photos-blur', '00000000-0000-0000-0000-000000000043/p1/blur.webp');
  perform set_config('zoujj.trusted', 'off', true);
end $$;

update public.profiles
set profession = 'Aviation Professional'
where id = '00000000-0000-0000-0000-000000000043';

do $$ begin
  if not exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000043' and is_complete
  ) then
    raise exception 'switching to exempt must keep profile complete';
  end if;
  if public.member_visible_primary_photo_url('00000000-0000-0000-0000-000000000043') is not null then
    raise exception 'photos must be hidden after switching to exempt';
  end if;
  if (select count(*) from public.profile_photos where user_id = '00000000-0000-0000-0000-000000000043') < 1 then
    raise exception 'switching to exempt must not auto-delete photos';
  end if;
end $$;

-- Connected other member must not see post-switch Aviation leftovers either
insert into public.contact_requests (sender_id, recipient_id, status)
values (
  '00000000-0000-0000-0000-000000000043',
  '00000000-0000-0000-0000-000000000042',
  'accepted'
)
on conflict (sender_id, recipient_id) do nothing;

set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000042');
do $$
declare
  v_rls int;
  v_full int;
  v_blur int;
begin
  if not public.is_photo_exempt_profile('00000000-0000-0000-0000-000000000043') then
    raise exception 'switch-to-Aviation: DEFINER exempt check failed for other viewer';
  end if;
  if public.member_visible_primary_photo_url('00000000-0000-0000-0000-000000000043') is not null then
    raise exception 'switch-to-Aviation: member_visible_primary_photo_url leaked to connected viewer';
  end if;
  if cardinality(public.member_visible_photo_urls('00000000-0000-0000-0000-000000000043')) <> 0 then
    raise exception 'switch-to-Aviation: member_visible_photo_urls leaked to connected viewer';
  end if;
  select count(*) into v_rls from public.profile_photos
  where user_id = '00000000-0000-0000-0000-000000000043';
  if v_rls <> 0 then
    raise exception 'switch-to-Aviation: connected viewer read % profile_photos row(s)', v_rls;
  end if;
  select count(*) into v_full from storage.objects
  where bucket_id = 'photos' and name like '00000000-0000-0000-0000-000000000043/%';
  if v_full <> 0 then
    raise exception 'switch-to-Aviation: connected viewer read % photos object(s)', v_full;
  end if;
  select count(*) into v_blur from storage.objects
  where bucket_id = 'photos-blur' and name like '00000000-0000-0000-0000-000000000043/%';
  if v_blur <> 0 then
    raise exception 'switch-to-Aviation: connected viewer read % blur object(s)', v_blur;
  end if;
end $$;
reset role;

-- New insert blocked after switch
do $$ begin
  begin
    insert into public.profile_photos(user_id, url, moderation)
    values ('00000000-0000-0000-0000-000000000043', '00000000-0000-0000-0000-000000000043/new', 'approved');
    raise exception 'post-switch insert should be blocked';
  exception
    when others then
      if sqlerrm not like 'PHOTO_EXEMPT:%' then
        raise exception 'unexpected post-switch insert error: %', sqlerrm;
      end if;
  end;
end $$;

-- Switching back to non-exempt without photos → incomplete (after deleting leftovers)
delete from public.profile_photos where user_id = '00000000-0000-0000-0000-000000000043';
update public.profiles
set profession = 'Engineer'
where id = '00000000-0000-0000-0000-000000000043';

do $$ begin
  if exists (
    select 1 from public.profiles
    where id = '00000000-0000-0000-0000-000000000043' and is_complete
  ) then
    raise exception 'returning to non-exempt without photos must be incomplete';
  end if;
end $$;

select 'M10 photo-exempt profession tests passed';
