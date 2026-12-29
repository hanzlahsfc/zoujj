-- M12: Website popup registration progress tracking (migrations 048 & 049)

do $$
declare
  v_existing_uid uuid := '00000000-0000-0000-0000-000000000201';
  v_new_uid      uuid := '00000000-0000-0000-0000-000000000202';
  v_other_uid    uuid := '00000000-0000-0000-0000-000000000203';
  v_reg          public.website_registrations;
  v_profile      public.profiles;
  v_failed       boolean;
begin
  -- 1. Pre-existing user synced via sync_website_registration_account
  insert into auth.users(id, email, created_at, email_confirmed_at)
  values (v_existing_uid, 'Existing@Example.com', now() - interval '5 days', now() - interval '5 days');

  insert into public.website_registrations(submission_id, email, details, photos)
  values (
    1001,
    'existing@example.com',
    '{"full_name":"Ayesha Khan","profession":"Doctor","email":"existing@example.com"}'::jsonb,
    '[]'::jsonb
  );

  perform public.sync_website_registration_account(1001);

  select * into v_reg from public.website_registrations where submission_id = 1001;
  assert v_reg.account_user_id = v_existing_uid, 'expected existing user linked';
  assert v_reg.account_created_at is not null, 'expected account_created_at populated';
  assert v_reg.email_verified_at is not null, 'expected email_verified_at populated';
  assert v_reg.account_created_at < v_reg.created_at, 'expected existing account created before submission';

  -- 2. New popup submission lifecycle: login_started -> home_clicked -> signup -> verify -> authenticated -> claim
  insert into public.website_registrations(submission_id, email, details, photos)
  values (
    1002,
    'newmember@example.com',
    jsonb_build_object(
      'relationship', 'Myself',
      'full_name', 'Bilal Ahmed',
      'gender', 'male',
      'date_of_birth', '1995-04-12',
      'marital_status', 'Never Married / Single',
      'religion', 'Islam',
      'sect', 'Sunni',
      'education', 'Bachelors',
      'profession', 'Engineer',
      'country', 'Pakistan',
      'province', 'Punjab',
      'home_city', 'Lahore',
      'city', 'Lahore',
      'area', 'DHA Phase 5',
      'mobile', '03001234567',
      'email', 'newmember@example.com'
    ),
    '[]'::jsonb
  );

  -- Record login_started twice
  perform public.record_website_registration_event(1002, 'login_started');
  perform public.record_website_registration_event(1002, 'login_started');
  select * into v_reg from public.website_registrations where submission_id = 1002;
  assert v_reg.login_started_at is not null, 'expected login_started_at set';
  assert v_reg.last_login_started_at >= v_reg.login_started_at, 'expected last_login_started_at >= login_started_at';
  assert v_reg.login_attempts = 2, format('expected 2 login_attempts, got %s', v_reg.login_attempts);

  -- Record home_clicked
  perform public.record_website_registration_event(1002, 'home_clicked');
  select * into v_reg from public.website_registrations where submission_id = 1002;
  assert v_reg.home_clicked_at is not null, 'expected home_clicked_at set';

  -- Invalid event raises
  v_failed := false;
  begin
    perform public.record_website_registration_event(1002, 'bogus_event');
  exception when others then
    v_failed := true;
  end;
  assert v_failed, 'expected invalid event name to raise';

  -- New auth.users signup (unverified) fires insert trigger
  insert into auth.users(id, email, email_confirmed_at)
  values (v_new_uid, 'NewMember@Example.com', null);

  select * into v_reg from public.website_registrations where submission_id = 1002;
  assert v_reg.account_user_id = v_new_uid, 'expected insert trigger to link new user';
  assert v_reg.account_created_at is not null, 'expected insert trigger to set account_created_at';
  assert v_reg.email_verified_at is null, 'expected email_verified_at still null before verification';

  -- Authenticated event rejected while email is unconfirmed
  v_failed := false;
  begin
    perform public.record_website_registration_event(1002, 'authenticated', v_new_uid);
  exception when others then
    v_failed := true;
  end;
  assert v_failed, 'expected unconfirmed user authenticated event to raise';

  -- Email verification fires update trigger
  update auth.users set email_confirmed_at = now() where id = v_new_uid;

  select * into v_reg from public.website_registrations where submission_id = 1002;
  assert v_reg.email_verified_at is not null, 'expected update trigger to set email_verified_at';

  -- Mismatched verified user rejected on authenticated event
  insert into auth.users(id, email, email_confirmed_at)
  values (v_other_uid, 'someoneelse@example.com', now());

  v_failed := false;
  begin
    perform public.record_website_registration_event(1002, 'authenticated', v_other_uid);
  exception when others then
    v_failed := true;
  end;
  assert v_failed, 'expected mismatched user authenticated event to raise';

  -- Matching verified user records authenticated event
  perform public.record_website_registration_event(1002, 'authenticated', v_new_uid);
  select * into v_reg from public.website_registrations where submission_id = 1002;
  assert v_reg.authenticated_at is not null, 'expected authenticated_at set';
  assert v_reg.account_user_id = v_new_uid, 'expected account_user_id preserved';

  -- Claiming profile populates public.profiles and stamps claimed_at via trigger
  perform public.accept_website_registration(v_new_uid, 1002, array[]::uuid[]);

  select * into v_reg from public.website_registrations where submission_id = 1002;
  assert v_reg.claimed_by = v_new_uid, 'expected claimed_by set';
  assert v_reg.claimed_at is not null, 'expected claimed_at stamped by trigger';
  assert v_reg.details = '{}'::jsonb, 'expected details scrubbed after claim';
  assert v_reg.photos = '[]'::jsonb, 'expected photos scrubbed after claim';

  select * into v_profile from public.profiles where id = v_new_uid;
  assert v_profile.full_name = 'Bilal Ahmed', 'expected profile full_name applied';
  assert v_profile.profession = 'Engineer', 'expected profile profession applied';

  -- Post-claim login_started does not increment login_attempts
  perform public.record_website_registration_event(1002, 'login_started');
  select * into v_reg from public.website_registrations where submission_id = 1002;
  assert v_reg.login_attempts = 2, 'expected login_attempts unchanged after claim';

  -- 3. Permission check: authenticated and anon cannot access table or RPCs
  assert not has_table_privilege('anon', 'public.website_registrations', 'SELECT'), 'anon must not select website_registrations';
  assert not has_table_privilege('authenticated', 'public.website_registrations', 'SELECT'), 'authenticated must not select website_registrations';
  assert has_table_privilege('service_role', 'public.website_registrations', 'SELECT'), 'service_role must select website_registrations';
  assert not has_function_privilege('authenticated', 'public.record_website_registration_event(bigint,text,uuid)', 'EXECUTE'), 'authenticated must not execute record_website_registration_event';
  assert not has_function_privilege('authenticated', 'public.sync_website_registration_account(bigint)', 'EXECUTE'), 'authenticated must not execute sync_website_registration_account';
  assert has_function_privilege('service_role', 'public.record_website_registration_event(bigint,text,uuid)', 'EXECUTE'), 'service_role must execute record_website_registration_event';
  assert has_function_privilege('service_role', 'public.sync_website_registration_account(bigint)', 'EXECUTE'), 'service_role must execute sync_website_registration_account';
end $$;
