-- Comprehensive PGlite / PostgreSQL tests for 035_matchmaking_compatibility.sql
-- Covers:
-- 1. Deactivated English placeholders + gender-filtered questions (get_my_qa + RLS)
-- 2. Wrong-gender question rejected + inactive question rejected
-- 3. Out-of-range answer rejected (4-option male Q1 vs 3-option questions + negative + direct table write blocked)
-- 4. Pre-request gate enforced + no answer visibility while pending
-- 5. Non-participant cannot read/write answers or decisions
-- 6. Waiting state before recipient answers (no 'Not answered yet.' rows; decision blocked until 3+3 answered)
-- 7. Mutual WhatsApp consent (hidden when only one agrees or chooses packages; revealed only when both choose exchange_whatsapp)
-- 8. Block protection revokes access immediately
-- 9. Close interaction sets status = 'closed', hides Q&A & numbers, and blocks any further actions

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000011', 'groom@zoujj.test'),
  ('00000000-0000-0000-0000-000000000012', 'bride@zoujj.test'),
  ('00000000-0000-0000-0000-000000000013', 'outsider@zoujj.test');

-- Seed approved primary photos + complete profiles (matching 027_house_new_accounts_only completion rule)
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation) values
    ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000012/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000013/p1', true, 'approved');
  perform set_config('zoujj.trusted', 'off', true);
end $$;

update public.profiles set
  full_name = 'Hamza Tariq',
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
  mobile = '03001111111',
  email = 'groom@zoujj.test'
where id = '00000000-0000-0000-0000-000000000011';

update public.profiles set
  full_name = 'Ayesha Siddiqui',
  date_of_birth = '1998-08-15',
  gender = 'female',
  relationship = 'My Daughter',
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
  mobile = '03002222222',
  email = 'bride@zoujj.test'
where id = '00000000-0000-0000-0000-000000000012';

update public.profiles set
  full_name = 'Bilal Outsider',
  date_of_birth = '1994-02-20',
  gender = 'male',
  relationship = 'Myself',
  marital_status = 'Never Married',
  religion = 'Islam',
  sect = 'Sunni',
  education = 'Bachelor''s',
  profession = 'Banker',
  country = 'Pakistan',
  province = 'Sindh',
  home_city = 'Karachi',
  city = 'Karachi',
  area = 'Clifton',
  house = 'Own',
  mobile = '03003333333',
  email = 'outsider@zoujj.test'
where id = '00000000-0000-0000-0000-000000000013';

do $$ begin
  if (select count(*) from public.profiles where is_complete) <> 3 then
    raise exception 'expected all 3 seeded profiles to be complete';
  end if;
end $$;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

set role authenticated;

-- ---------- 1. Gender filtering & placeholder deactivation ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000011'); -- male
do $$ begin
  if (select count(*) from public.qa_questions) <> 3 then
    raise exception 'male RLS should see exactly 3 active male questions';
  end if;
  if exists (select 1 from public.qa_questions where target_gender <> 'male' or id <= 8) then
    raise exception 'male saw non-male or placeholder question';
  end if;
  if (select count(*) from public.get_my_qa()) <> 3 then
    raise exception 'male get_my_qa should return 3 questions';
  end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000012'); -- female
do $$ begin
  if (select count(*) from public.qa_questions) <> 3 then
    raise exception 'female RLS should see exactly 3 active female questions';
  end if;
  if exists (select 1 from public.qa_questions where target_gender <> 'female' or id <= 8) then
    raise exception 'female saw non-female or placeholder question';
  end if;
  if (select count(*) from public.get_my_qa()) <> 3 then
    raise exception 'female get_my_qa should return 3 questions';
  end if;
end $$;

-- ---------- 2. Wrong-gender & inactive question rejected ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000011'); -- male
do $$
declare r record;
begin
  select * into r from public.save_qa_answer(201::smallint, 0::smallint);
  if r.success then raise exception 'male must not answer female question 201'; end if;

  select * into r from public.save_qa_answer(1::smallint, 0::smallint);
  if r.success then raise exception 'inactive placeholder question 1 must be rejected'; end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000012'); -- female
do $$
declare r record;
begin
  select * into r from public.save_qa_answer(101::smallint, 0::smallint);
  if r.success then raise exception 'female must not answer male question 101'; end if;
end $$;

-- ---------- 3. Out-of-range answer rejected + direct write blocked ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000011'); -- male
do $$
declare r record;
begin
  -- Male Q1 (101) has 4 options (0..3): -1 and 4 fail, 3 succeeds
  select * into r from public.save_qa_answer(101::smallint, (-1)::smallint);
  if r.success then raise exception 'negative index must fail'; end if;

  select * into r from public.save_qa_answer(101::smallint, 4::smallint);
  if r.success then raise exception 'index 4 on 4-option question must fail'; end if;

  -- Male Q2 (102) has 3 options (0..2): 3 fails
  select * into r from public.save_qa_answer(102::smallint, 3::smallint);
  if r.success then raise exception 'index 3 on 3-option question must fail'; end if;

  -- Direct insert into qa_answers must fail
  begin
    insert into public.qa_answers(user_id, question_id, answer_index)
    values ('00000000-0000-0000-0000-000000000011', 101, 99);
    raise exception 'direct qa_answers insert should have been blocked';
  exception when insufficient_privilege or check_violation then
    null;
  end;
end $$;

-- ---------- 4. Pre-request gate & pending visibility ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000011'); -- male sender
do $$ begin
  -- Sending request before answering all 3 male questions fails
  begin
    perform public.send_contact_request('00000000-0000-0000-0000-000000000012');
    raise exception 'send_contact_request should require all 3 answers';
  exception when others then
    if sqlerrm not like '%answer compatibility questions first%' then raise; end if;
  end;
end $$;

-- Male answers all 3 male questions (including option D = index 3 on Q101)
do $$
declare r record;
begin
  select * into r from public.save_qa_answer(101::smallint, 3::smallint);
  if not r.success then raise exception '101 answer 3 failed: %', r.error_msg; end if;
  select * into r from public.save_qa_answer(102::smallint, 0::smallint);
  if not r.success then raise exception '102 answer 0 failed: %', r.error_msg; end if;
  select * into r from public.save_qa_answer(103::smallint, 1::smallint);
  if not r.success then raise exception '103 answer 1 failed: %', r.error_msg; end if;
end $$;

-- M07: grant a contact credit before the paid send
reset role;
do $$ begin
  perform public.adjust_contact_credits(
    '00000000-0000-0000-0000-000000000011', 2, 'admin'::public.point_source, 'admin_adjust', null, null, null
  );
end $$;
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000011');

-- Now send request succeeds
do $$
declare req_id uuid;
begin
  req_id := public.send_contact_request('00000000-0000-0000-0000-000000000012');
  if req_id is null then raise exception 'expected request id'; end if;
end $$;

-- Recipient CANNOT view sender's answers while request is still pending
select pg_temp.act_as('00000000-0000-0000-0000-000000000012'); -- female recipient
do $$
declare req_id uuid;
begin
  select id into req_id from public.my_contact_requests() limit 1;
  if (select count(*) from public.qa_answers where user_id = '00000000-0000-0000-0000-000000000011') <> 0 then
    raise exception 'pending recipient leaked sender qa_answers via RLS';
  end if;
  begin
    perform public.get_connection_matchmaking(req_id);
    raise exception 'pending connection should not allow get_connection_matchmaking';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- ---------- 5. Accept + Non-participant isolation + Waiting state ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000012'); -- female accepts
do $$
declare req_id uuid;
begin
  select id into req_id from public.my_contact_requests() limit 1;
  perform public.respond_contact_request(req_id, true);
end $$;

-- Non-participant (outsider) cannot read or write anything
select pg_temp.act_as('00000000-0000-0000-0000-000000000013');
do $$
declare
  req_id uuid;
  r record;
begin
  -- Find req_id via superuser helper check is impossible as authenticated, so pass known query check:
  if (select count(*) from public.qa_answers) <> 0 then
    raise exception 'outsider read qa_answers';
  end if;
  if (select count(*) from public.connection_decisions) <> 0 then
    raise exception 'outsider read connection_decisions';
  end if;
end $$;

-- Look up connection id as participant 1 (male)
select pg_temp.act_as('00000000-0000-0000-0000-000000000011');
do $$
declare
  req_id uuid;
  st jsonb;
  dec record;
begin
  select id into req_id from public.my_contact_requests() limit 1;
  perform set_config('test.req_id', req_id::text, false);

  -- Male checks state BEFORE female has answered her 3 questions:
  -- their_questions must be [] (no unanswered placeholder rows!), both_answered = false
  st := public.get_connection_matchmaking(req_id);
  if (st ->> 'both_answered')::boolean then
    raise exception 'both_answered must be false before female answers';
  end if;
  if jsonb_array_length(st -> 'their_questions') <> 0 then
    raise exception 'their_questions should have 0 rows until answered';
  end if;

  -- Decision before both answered is rejected
  select * into dec from public.save_connection_decision(req_id, 'exchange_whatsapp');
  if dec.success then
    raise exception 'decision must be rejected until both members answer 3+3';
  end if;

  -- WhatsApp/mobile on member_profile must STILL be null even though accepted!
  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000012')) is not null then
    raise exception 'mobile leaked on member_profile before mutual WhatsApp consent';
  end if;
end $$;

-- Outsider with exact UUID still cannot read/write
select pg_temp.act_as('00000000-0000-0000-0000-000000000013');
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  dec record;
begin
  begin
    perform public.get_connection_matchmaking(req_id);
    raise exception 'outsider accessed get_connection_matchmaking';
  exception when insufficient_privilege then
    null;
  end;

  select * into dec from public.save_connection_decision(req_id, 'exchange_whatsapp');
  if dec.success then
    raise exception 'outsider saved connection decision';
  end if;

  begin
    insert into public.connection_decisions(connection_id, user_id, choice)
    values (req_id, '00000000-0000-0000-0000-000000000013', 'exchange_whatsapp');
    raise exception 'direct insert on connection_decisions should be blocked';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- ---------- 6. Female answers her 3 questions -> 3+3 complete ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000012');
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  r record;
  st jsonb;
begin
  select * into r from public.save_qa_answer(201::smallint, 2::smallint);
  if not r.success then raise exception '201 failed'; end if;
  select * into r from public.save_qa_answer(202::smallint, 1::smallint);
  if not r.success then raise exception '202 failed'; end if;
  select * into r from public.save_qa_answer(203::smallint, 0::smallint);
  if not r.success then raise exception '203 failed'; end if;

  st := public.get_connection_matchmaking(req_id);
  if not (st ->> 'both_answered')::boolean then
    raise exception 'both_answered should now be true';
  end if;
  if jsonb_array_length(st -> 'their_questions') <> 3 then
    raise exception 'female should see male 3 answered questions';
  end if;
  if st ->> 'other_whatsapp' is not null then
    raise exception 'other_whatsapp must be null before mutual consent';
  end if;
end $$;

-- ---------- 7. Mutual WhatsApp consent ----------
-- Male chooses exchange_whatsapp -> still waiting on female
select pg_temp.act_as('00000000-0000-0000-0000-000000000011');
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  dec record;
  st jsonb;
begin
  select * into dec from public.save_connection_decision(req_id, 'exchange_whatsapp');
  if not dec.success or dec.mutual_whatsapp or dec.other_whatsapp is not null then
    raise exception 'one-sided exchange_whatsapp must not reveal number';
  end if;

  st := public.get_connection_matchmaking(req_id);
  if st ->> 'other_whatsapp' is not null then
    raise exception 'male saw bride whatsapp with one-sided consent';
  end if;
  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000012')) is not null then
    raise exception 'member_profile leaked mobile with one-sided consent';
  end if;
end $$;

-- Female first chooses 'packages' -> recorded, still not mutual WhatsApp
select pg_temp.act_as('00000000-0000-0000-0000-000000000012');
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  dec record;
begin
  select * into dec from public.save_connection_decision(req_id, 'packages');
  if not dec.success or dec.mutual_whatsapp or dec.other_whatsapp is not null then
    raise exception 'packages choice should succeed without revealing whatsapp';
  end if;
end $$;

-- Female now chooses 'exchange_whatsapp' -> MUTUAL CONSENT! Both see numbers!
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  dec record;
  st jsonb;
begin
  select * into dec from public.save_connection_decision(req_id, 'exchange_whatsapp');
  if not dec.success or not dec.mutual_whatsapp or dec.other_whatsapp <> '03001111111' then
    raise exception 'expected groom whatsapp 03001111111 on mutual consent, got %', dec.other_whatsapp;
  end if;

  st := public.get_connection_matchmaking(req_id);
  if st ->> 'other_whatsapp' <> '03001111111' then
    raise exception 'female get_connection_matchmaking missing groom whatsapp';
  end if;
  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000011')) <> '03001111111' then
    raise exception 'female member_profile missing groom mobile after mutual consent';
  end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000011');
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  st jsonb;
begin
  st := public.get_connection_matchmaking(req_id);
  if st ->> 'other_whatsapp' <> '03002222222' then
    raise exception 'male get_connection_matchmaking missing bride whatsapp';
  end if;
  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000012')) <> '03002222222' then
    raise exception 'male member_profile missing bride mobile after mutual consent';
  end if;
end $$;

-- ---------- 8. Block protection ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000012');
select public.block_member('00000000-0000-0000-0000-000000000011');

select pg_temp.act_as('00000000-0000-0000-0000-000000000011');
do $$
declare req_id uuid := current_setting('test.req_id')::uuid;
begin
  begin
    perform public.get_connection_matchmaking(req_id);
    raise exception 'blocked user should not access matchmaking';
  exception when insufficient_privilege then
    null;
  end;
  if (select count(*) from public.member_profile('00000000-0000-0000-0000-000000000012')) <> 0 then
    raise exception 'blocked user saw member_profile';
  end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000012');
select public.unblock_member('00000000-0000-0000-0000-000000000011');

-- ---------- 9. Close interaction blocks further actions & hides Q&A/numbers ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000012');
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  dec record;
  st jsonb;
begin
  select * into dec from public.save_connection_decision(req_id, 'close');
  if not dec.success or not dec.closed or dec.other_whatsapp is not null then
    raise exception 'close decision failed';
  end if;

  st := public.get_connection_matchmaking(req_id);
  if st ->> 'status' <> 'closed'
     or jsonb_array_length(st -> 'their_questions') <> 0
     or st ->> 'other_whatsapp' is not null then
    raise exception 'closed connection leaked answers or whatsapp';
  end if;
end $$;

-- Male checks after close: no Q&A answers, no WhatsApp, no further decisions, cannot reopen
select pg_temp.act_as('00000000-0000-0000-0000-000000000011');
do $$
declare
  req_id uuid := current_setting('test.req_id')::uuid;
  dec record;
  st jsonb;
begin
  st := public.get_connection_matchmaking(req_id);
  if st ->> 'status' <> 'closed'
     or jsonb_array_length(st -> 'their_questions') <> 0
     or st ->> 'other_whatsapp' is not null then
    raise exception 'other party still saw answers or whatsapp after close';
  end if;

  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000012')) is not null then
    raise exception 'member_profile leaked mobile after close';
  end if;

  if (select count(*) from public.qa_answers where user_id = '00000000-0000-0000-0000-000000000012') <> 0 then
    raise exception 'qa_answers RLS leaked answers after close';
  end if;

  select * into dec from public.save_connection_decision(req_id, 'exchange_whatsapp');
  if dec.success then
    raise exception 'closed connection must reject further decisions';
  end if;

  begin
    perform public.reopen_contact_request(req_id);
    raise exception 'closed connection must not reopen';
  exception when others then
    if sqlerrm not like '%request not found%' then raise; end if;
  end;
end $$;

reset role;
select 'M08 matchmaking compatibility tests passed';
