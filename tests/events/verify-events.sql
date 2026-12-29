-- ============================================================================
-- Zoujj Events database verification script (for migration 055_events.sql)
-- ============================================================================
--
-- WHAT IT DOES
--   Runs self-contained assertions against the live database immediately after
--   055_events.sql is applied:
--     [3]  event_by_slug(slug) returns the test event for a public/anon caller.
--     [4a] directory_page() as an event member returns only the same-event
--          member (not the main profile, not the caller themselves).
--     [4b] directory_page() as a main member returns no event member.
--     [5]  An authenticated event member cannot change their profiles.event_id
--          to a different event; the guard rejects the update and the row keeps
--          its original event_id.
--     [6a] Admin RPCs reject a non-admin authenticated caller.
--     [6b] Admin RPCs work for an admin caller: admin_events_list,
--          admin_event_upsert (update and create), admin_event_applicants,
--          admin_event_move_to_main.
--     [7]  RLS on zoujj_events hides rows from authenticated non-admins and
--          allows admin reads; direct non-admin writes are denied.
--
--   Fixtures created (all inside the transaction): two test events, three test
--   auth.users rows + profiles (male event member, female event member, main
--   member), and an admin auth user/profile only if the database has no admin
--   already. Everything is rolled back at the end, so no test rows remain.
--
-- HOW TO RUN
--   Supabase SQL editor:
--     1. Open SQL Editor as the project owner (runs as postgres).
--     2. Paste this entire file and click Run.
--     3. If a check fails, the batch stops with an exception containing FAIL
--        and the reason. If the editor leaves the session in an aborted
--        transaction, run:  rollback;
--
--   psql (direct Postgres connection, e.g. the Supabase direct/session
--   connection string for the postgres user -- NOT an anon/authenticated JWT):
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/events/verify-events.sql
--
--   Requirements / notes:
--     * Run as postgres or supabase_admin (table owner/superuser). The script
--       needs to insert into auth.users/public.zoujj_events/public.profiles for
--       fixtures and uses SET LOCAL ROLE anon/authenticated to simulate callers,
--       then RESET ROLE.
--     * The script begins with BEGIN and ends with ROLLBACK. Do not commit it.
--     * Successful checks emit NOTICE lines beginning with PASS.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- SETUP: create rolled-back fixtures and store their ids in custom GUCs
-- ----------------------------------------------------------------------------
do $$
declare
  v_suffix text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  v_slug text := 'zz-events-verify-' || v_suffix;
  v_event uuid;
  v_other uuid;
  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_main uuid := gen_random_uuid();
  v_admin uuid;
  v_email_a text := 'events-verify-a-' || v_suffix || '@example.test';
  v_email_b text := 'events-verify-b-' || v_suffix || '@example.test';
  v_email_main text := 'events-verify-main-' || v_suffix || '@example.test';
  v_email_admin text := 'events-verify-admin-' || v_suffix || '@example.test';
begin
  -- Two events: the test event and a second open event used as the forbidden
  -- event_id target for the profile guard check.
  insert into public.zoujj_events (
    slug, name, city, venue, event_date, time_label, description,
    contact_limit, registration_open
  ) values (
    v_slug,
    'Events Verification Test Event',
    'Lahore',
    'Events Test Venue',
    current_date + 10,
    '3:00 PM to 8:00 PM',
    'Rolled-back verification fixture for 055_events.sql',
    5,
    true
  )
  returning id into v_event;

  insert into public.zoujj_events (
    slug, name, city, venue, event_date, contact_limit, registration_open
  ) values (
    v_slug || '-other',
    'Events Verification Other Event',
    'Lahore',
    'Events Test Venue',
    current_date + 11,
    5,
    true
  )
  returning id into v_other;

  -- Auth users are required by profiles.id -> auth.users(id). Inserting them
  -- fires public.handle_new_user(), which creates stub profile rows; delete
  -- those stubs and insert the full fixture profiles with event_id directly.
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
  (
    '00000000-0000-0000-0000-000000000000', v_a, 'authenticated', 'authenticated',
    v_email_a, null, now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000', v_b, 'authenticated', 'authenticated',
    v_email_b, null, now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000', v_main, 'authenticated', 'authenticated',
    v_email_main, null, now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );

  delete from public.profiles where id in (v_a, v_b, v_main);

  -- All three profiles satisfy the full completeness rule from 052/053 so
  -- profile_is_complete() sets is_complete = true via the recompute trigger.
  insert into public.profiles (
    id, full_name, date_of_birth, gender, city, home_city, area, country,
    religion, sect, relationship, marital_status, education, profession,
    house, mobile, email, is_visible, role, status, event_id
  ) values
  (
    v_a,
    'Events Verify Male',
    date '1995-01-15',
    'male'::public.gender_type,
    'Lahore',
    'Lahore',
    'Model Town',
    'Pakistan',
    'Islam',
    'Sunni',
    'Son',
    'Never Married',
    'Bachelors',
    'Engineer',
    'Own House',
    '03001234567',
    v_email_a,
    true,
    'member'::public.user_role,
    'active'::public.account_status,
    v_event
  ),
  (
    v_b,
    'Events Verify Female',
    date '1996-02-20',
    'female'::public.gender_type,
    'Lahore',
    'Lahore',
    'Model Town',
    'Pakistan',
    'Islam',
    'Sunni',
    'Daughter',
    'Never Married',
    'Masters',
    'Doctor',
    'Own House',
    '03001234568',
    v_email_b,
    true,
    'member'::public.user_role,
    'active'::public.account_status,
    v_event
  ),
  (
    v_main,
    'Events Verify Main',
    date '1994-03-10',
    'male'::public.gender_type,
    'Lahore',
    'Lahore',
    'Model Town',
    'Pakistan',
    'Islam',
    'Sunni',
    'Son',
    'Never Married',
    'Bachelors',
    'Accountant',
    'Own House',
    '03001234569',
    v_email_main,
    true,
    'member'::public.user_role,
    'active'::public.account_status,
    null
  );

  if exists (
    select 1
    from public.profiles p
    where p.id in (v_a, v_b, v_main)
      and (
        not p.is_complete
        or not p.is_visible
        or p.status <> 'active'::public.account_status
        or p.role <> 'member'::public.user_role
      )
  ) then
    raise exception
      'Fixture setup failed: test profiles are not complete/visible/active. Check profile_is_complete() requirements/constraints before trusting later assertions.';
  end if;

  if (select count(*) from public.profiles where event_id = v_event) <> 2 then
    raise exception 'Fixture setup failed: expected exactly 2 profiles in the test event, found %',
      (select count(*) from public.profiles where event_id = v_event);
  end if;

  -- Prefer an existing admin; otherwise create a rolled-back test admin.
  select p.id into v_admin
  from public.profiles p
  where p.role = 'admin'::public.user_role
  order by p.created_at asc
  limit 1;

  if v_admin is null then
    v_admin := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000', v_admin, 'authenticated', 'authenticated',
      v_email_admin, null, now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
    );

    delete from public.profiles where id = v_admin;

    insert into public.profiles (id, role, full_name, email)
    values (v_admin, 'admin'::public.user_role, 'Events Verify Admin', v_email_admin);
  end if;

  perform set_config('zoujj_test.event_id', v_event::text, true);
  perform set_config('zoujj_test.other_event_id', v_other::text, true);
  perform set_config('zoujj_test.slug', v_slug, true);
  perform set_config('zoujj_test.member_a', v_a::text, true);
  perform set_config('zoujj_test.member_b', v_b::text, true);
  perform set_config('zoujj_test.main_member', v_main::text, true);
  perform set_config('zoujj_test.admin_id', v_admin::text, true);

  raise notice 'SETUP: event=% slug=% member_a=% member_b=% main=% admin=%',
    v_event, v_slug, v_a, v_b, v_main, v_admin;
end $$;

-- ----------------------------------------------------------------------------
-- CHECK 3: event_by_slug returns the event (called as anon)
-- ----------------------------------------------------------------------------
select
  set_config('request.jwt.claims', '{"role":"anon"}', true),
  set_config('request.jwt.claim', '{"role":"anon"}', true),
  set_config('request.jwt.claim.sub', '', true),
  set_config('request.jwt.claim.role', 'anon', true);

set local role anon;

do $$
declare
  v_id uuid := current_setting('zoujj_test.event_id')::uuid;
  v_slug text := current_setting('zoujj_test.slug');
  v_result_id uuid;
  v_result_slug text;
begin
  select f.id, f.slug
    into v_result_id, v_result_slug
  from public.event_by_slug(v_slug) f;

  if v_result_id is distinct from v_id then
    raise exception 'FAIL [3]: event_by_slug(%) did not return the test event (expected id %, got %)',
      v_slug, v_id, v_result_id;
  end if;

  if v_result_slug is distinct from v_slug then
    raise exception 'FAIL [3]: event_by_slug(%) returned slug %, expected %',
      v_slug, v_result_slug, v_slug;
  end if;

  if exists (select 1 from public.event_by_slug(v_slug || '-missing')) then
    raise exception 'FAIL [3]: event_by_slug returned a row for a missing slug';
  end if;

  raise notice 'PASS [3]: event_by_slug returns the test event for public/anon and nothing for a missing slug';
end $$;

reset role;

-- ----------------------------------------------------------------------------
-- CHECK 4a: directory_page as event member A -> only event member B
-- ----------------------------------------------------------------------------
select
  set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('zoujj_test.member_a')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim', jsonb_build_object('sub', current_setting('zoujj_test.member_a')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim.sub', current_setting('zoujj_test.member_a'), true),
  set_config('request.jwt.claim.role', 'authenticated', true);

set local role authenticated;

do $$
declare
  v_a uuid := current_setting('zoujj_test.member_a')::uuid;
  v_b uuid := current_setting('zoujj_test.member_b')::uuid;
  v_main uuid := current_setting('zoujj_test.main_member')::uuid;
  v_ids uuid[];
begin
  select coalesce(array_agg(d.id order by d.id), '{}'::uuid[])
    into v_ids
  from public.directory_page(p_limit => 50) d;

  if v_ids <> array[v_b] then
    raise exception
      'FAIL [4a]: directory_page as event member A (%) returned %, expected only same-event member B (%) and not main member (%) or self',
      v_a, v_ids, v_b, v_main;
  end if;

  if v_main = any(v_ids) then
    raise exception 'FAIL [4a]: directory_page as event member A leaked the main profile %', v_main;
  end if;

  if v_a = any(v_ids) then
    raise exception 'FAIL [4a]: directory_page as event member A returned the caller themselves %', v_a;
  end if;

  raise notice 'PASS [4a]: directory_page as event member returns only the same-event member (main profile is excluded)';
end $$;

-- ----------------------------------------------------------------------------
-- CHECK 4b: directory_page as main member -> no event members
-- ----------------------------------------------------------------------------
select
  set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('zoujj_test.main_member')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim', jsonb_build_object('sub', current_setting('zoujj_test.main_member')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim.sub', current_setting('zoujj_test.main_member'), true),
  set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_a uuid := current_setting('zoujj_test.member_a')::uuid;
  v_b uuid := current_setting('zoujj_test.member_b')::uuid;
  v_ids uuid[];
begin
  select coalesce(array_agg(d.id), '{}'::uuid[])
    into v_ids
  from public.directory_page(p_limit => 50) d;

  if v_a = any(v_ids) or v_b = any(v_ids) then
    raise exception
      'FAIL [4b]: directory_page as main member leaked event member(s): returned % (event members are % and %)',
      v_ids, v_a, v_b;
  end if;

  raise notice 'PASS [4b]: directory_page as main member returns no event members (% main-directory rows returned)',
    coalesce(cardinality(v_ids), 0);
end $$;

-- ----------------------------------------------------------------------------
-- CHECK 5: authenticated member cannot move themselves to a different event
-- ----------------------------------------------------------------------------
select
  set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('zoujj_test.member_b')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim', jsonb_build_object('sub', current_setting('zoujj_test.member_b')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim.sub', current_setting('zoujj_test.member_b'), true),
  set_config('request.jwt.claim.role', 'authenticated', true),
  set_config('zoujj.trusted', 'off', true);

do $$
declare
  v_b uuid := current_setting('zoujj_test.member_b')::uuid;
  v_other uuid := current_setting('zoujj_test.other_event_id')::uuid;
  v_blocked boolean := false;
  v_state text;
  v_msg text;
begin
  begin
    update public.profiles
    set event_id = v_other
    where id = v_b;
  exception when others then
    v_blocked := true;
    v_state := sqlstate;
    v_msg := sqlerrm;
  end;

  if not v_blocked then
    raise exception
      'FAIL [5]: authenticated member B (%) was able to change profiles.event_id to another event (%); guard did not block the update',
      v_b, v_other;
  end if;

  if v_msg not ilike '%cannot modify event_id%' then
    raise exception 'FAIL [5]: event_id update was rejected by an unexpected error (sqlstate %, message: %)',
      v_state, v_msg;
  end if;

  raise notice 'PASS [5]: guard blocks changing profiles.event_id to a different event as authenticated member (sqlstate %, message: %)',
    v_state, v_msg;
end $$;

do $$
declare
  v_b uuid := current_setting('zoujj_test.member_b')::uuid;
  v_event uuid := current_setting('zoujj_test.event_id')::uuid;
  v_cur uuid;
begin
  select p.event_id into v_cur
  from public.profiles p
  where p.id = v_b;

  if v_cur is distinct from v_event then
    raise exception 'FAIL [5b]: member B event_id changed after blocked update (expected %, got %)',
      v_event, v_cur;
  end if;

  raise notice 'PASS [5b]: member B still belongs to the test event after the blocked update';
end $$;

-- ----------------------------------------------------------------------------
-- CHECK 6a + 7: non-admin authenticated caller is rejected by admin RPCs,
--              and RLS on zoujj_events hides rows / blocks writes
-- ----------------------------------------------------------------------------
select
  set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('zoujj_test.member_a')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim', jsonb_build_object('sub', current_setting('zoujj_test.member_a')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim.sub', current_setting('zoujj_test.member_a'), true),
  set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_event uuid := current_setting('zoujj_test.event_id')::uuid;
  v_b uuid := current_setting('zoujj_test.member_b')::uuid;
  v_slug text := current_setting('zoujj_test.slug');
  v_rejected boolean;
  v_state text;
  v_cnt int;
begin
  -- admin_events_list
  v_rejected := false;
  begin
    perform 1 from public.admin_events_list();
  exception when others then
    if sqlstate = '42501' and sqlerrm ilike '%admin only%' then
      v_rejected := true;
    else
      raise exception 'FAIL [6a]: admin_events_list rejected non-admin with unexpected error (sqlstate %, message %)',
        sqlstate, sqlerrm;
    end if;
  end;
  if not v_rejected then
    raise exception 'FAIL [6a]: admin_events_list did not reject a non-admin caller';
  end if;

  -- admin_event_upsert (must reject before creating anything)
  v_rejected := false;
  begin
    perform public.admin_event_upsert(
      p_id => null,
      p_slug => v_slug || '-should-not-create',
      p_name => 'Should Not Exist',
      p_city => 'Lahore',
      p_venue => 'No Venue',
      p_event_date => current_date + 1
    );
  exception when others then
    if sqlstate = '42501' and sqlerrm ilike '%admin only%' then
      v_rejected := true;
    else
      raise exception 'FAIL [6a]: admin_event_upsert rejected non-admin with unexpected error (sqlstate %, message %)',
        sqlstate, sqlerrm;
    end if;
  end;
  if not v_rejected then
    raise exception 'FAIL [6a]: admin_event_upsert did not reject a non-admin caller';
  end if;

  -- admin_event_applicants
  v_rejected := false;
  begin
    perform 1 from public.admin_event_applicants(v_event);
  exception when others then
    if sqlstate = '42501' and sqlerrm ilike '%admin only%' then
      v_rejected := true;
    else
      raise exception 'FAIL [6a]: admin_event_applicants rejected non-admin with unexpected error (sqlstate %, message %)',
        sqlstate, sqlerrm;
    end if;
  end;
  if not v_rejected then
    raise exception 'FAIL [6a]: admin_event_applicants did not reject a non-admin caller';
  end if;

  -- admin_event_move_to_main
  v_rejected := false;
  begin
    perform public.admin_event_move_to_main(v_b);
  exception when others then
    if sqlstate = '42501' and sqlerrm ilike '%admin only%' then
      v_rejected := true;
    else
      raise exception 'FAIL [6a]: admin_event_move_to_main rejected non-admin with unexpected error (sqlstate %, message %)',
        sqlstate, sqlerrm;
    end if;
  end;
  if not v_rejected then
    raise exception 'FAIL [6a]: admin_event_move_to_main did not reject a non-admin caller';
  end if;

  raise notice 'PASS [6a]: all admin RPCs reject a non-admin authenticated caller (admin only / 42501)';

  -- [7] RLS on zoujj_events: non-admin authenticated SELECT sees no rows.
  select count(*) into v_cnt
  from public.zoujj_events
  where id = v_event;

  if v_cnt <> 0 then
    raise exception 'FAIL [7]: RLS allowed authenticated non-admin to read zoujj_events (rows seen: %)', v_cnt;
  end if;

  -- [7] Non-admin authenticated direct write must be denied (only SELECT granted).
  v_state := null;
  begin
    update public.zoujj_events
    set name = 'Hacked By Non-Admin'
    where id = v_event;
  exception when others then
    v_state := sqlstate;
  end;

  if v_state is distinct from '42501' then
    raise exception 'FAIL [7]: authenticated non-admin update on zoujj_events was not denied with 42501 (got %)',
      coalesce(v_state, 'no error');
  end if;

  raise notice 'PASS [7]: RLS on zoujj_events hides rows from authenticated non-admin and denies direct writes';
end $$;

-- ----------------------------------------------------------------------------
-- CHECK 6b + 7: admin caller can use all admin RPCs and read zoujj_events
-- ----------------------------------------------------------------------------
select
  set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('zoujj_test.admin_id')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim', jsonb_build_object('sub', current_setting('zoujj_test.admin_id')::uuid, 'role', 'authenticated')::text, true),
  set_config('request.jwt.claim.sub', current_setting('zoujj_test.admin_id'), true),
  set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_event uuid := current_setting('zoujj_test.event_id')::uuid;
  v_slug text := current_setting('zoujj_test.slug');
  v_a uuid := current_setting('zoujj_test.member_a')::uuid;
  v_b uuid := current_setting('zoujj_test.member_b')::uuid;
  v_main uuid := current_setting('zoujj_test.main_member')::uuid;
  v_admin uuid := current_setting('zoujj_test.admin_id')::uuid;
  v_found boolean;
  v_applicant_count bigint;
  v_upserted uuid;
  v_created uuid;
  v_ids uuid[];
  v_cnt int;
begin
  -- admin_events_list: test event present with applicant_count = 2
  select true, e.applicant_count
    into v_found, v_applicant_count
  from public.admin_events_list() e
  where e.id = v_event;

  if v_found is not true then
    raise exception 'FAIL [6b]: admin_events_list did not include test event % for admin %', v_event, v_admin;
  end if;

  if v_applicant_count <> 2 then
    raise exception 'FAIL [6b]: admin_events_list applicant_count for test event is %, expected 2',
      v_applicant_count;
  end if;

  raise notice 'PASS [6b]: admin_events_list works for admin and reports applicant_count=2';

  -- admin_event_upsert: update the existing test event
  v_upserted := public.admin_event_upsert(
    p_id => v_event,
    p_slug => v_slug,
    p_name => 'Events Verification Test Event (updated)',
    p_city => 'Lahore',
    p_venue => 'Updated Test Venue',
    p_event_date => current_date + 12,
    p_time_label => '4:00 PM to 9:00 PM',
    p_description => 'Updated by tests/events/verify-events.sql',
    p_contact_limit => 3,
    p_registration_open => true
  );

  if v_upserted is distinct from v_event then
    raise exception 'FAIL [6b]: admin_event_upsert(update) returned %, expected %', v_upserted, v_event;
  end if;

  select true into v_found
  from public.zoujj_events e
  where e.id = v_event
    and e.name = 'Events Verification Test Event (updated)'
    and e.venue = 'Updated Test Venue'
    and e.contact_limit = 3
    and e.event_date = current_date + 12;

  if v_found is not true then
    raise exception 'FAIL [6b]: admin_event_upsert(update) did not persist the updated event fields';
  end if;

  -- admin_event_upsert: create a new event
  v_created := public.admin_event_upsert(
    p_id => null,
    p_slug => v_slug || '-created',
    p_name => 'Events Verification Created Event',
    p_city => 'Lahore',
    p_venue => 'Created Test Venue',
    p_event_date => current_date + 13,
    p_contact_limit => 4
  );

  if v_created is null then
    raise exception 'FAIL [6b]: admin_event_upsert(create) did not return a new event id';
  end if;

  select true into v_found
  from public.zoujj_events e
  where e.id = v_created
    and e.slug = v_slug || '-created'
    and e.contact_limit = 4
    and e.registration_open = true;

  if v_found is not true then
    raise exception 'FAIL [6b]: admin_event_upsert(create) did not persist the created event %', v_created;
  end if;

  raise notice 'PASS [6b]: admin_event_upsert works for admin (update existing and create new)';

  -- admin_event_applicants: exactly the two event members, never the main profile
  select count(*), array_agg(a.id)
    into v_cnt, v_ids
  from public.admin_event_applicants(v_event) a;

  if v_cnt <> 2 or not (v_a = any(v_ids) and v_b = any(v_ids)) then
    raise exception 'FAIL [6b]: admin_event_applicants(%) returned % rows [%], expected exactly % and %',
      v_event, v_cnt, v_ids, v_a, v_b;
  end if;

  if v_main = any(v_ids) then
    raise exception 'FAIL [6b]: admin_event_applicants included main profile %', v_main;
  end if;

  raise notice 'PASS [6b]: admin_event_applicants returns the two event members only';

  -- add an extra sanity guard: existing main member not counted
  if (select event_id from public.profiles where id = v_main) is not null then
    raise exception 'FAIL [6b]: main fixture profile % unexpectedly has an event_id', v_main;
  end if;

  -- admin_event_move_to_main: clears event_id and updates applicant count
  perform public.admin_event_move_to_main(v_a);

  select true into v_found
  from public.profiles p
  where p.id = v_a and p.event_id is null;

  if v_found is not true then
    raise exception 'FAIL [6b]: admin_event_move_to_main(%) did not clear profiles.event_id', v_a;
  end if;

  select count(*) into v_cnt
  from public.admin_event_applicants(v_event);

  if v_cnt <> 1 then
    raise exception 'FAIL [6b]: after admin_event_move_to_main, admin_event_applicants count is %, expected 1', v_cnt;
  end if;

  raise notice 'PASS [6b]: admin_event_move_to_main clears event_id and updates applicant list';

  -- [7] RLS admin read: admin sees the test event directly
  select count(*) into v_cnt
  from public.zoujj_events
  where id = v_event;

  if v_cnt <> 1 then
    raise exception 'FAIL [7]: RLS did not allow admin to read zoujj_events test event (rows seen: %)', v_cnt;
  end if;

  raise notice 'PASS [7]: RLS allows admin reads of zoujj_events';
end $$;

reset role;

do $$
begin
  raise notice 'PASS: all Zoujj events verification checks completed; rolling back fixtures';
end $$;

rollback;
