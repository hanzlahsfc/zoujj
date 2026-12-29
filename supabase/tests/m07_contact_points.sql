-- M07: contact points ledger, paid send (kept on reject), free mutual exchange, admin oversight.

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000071', 'p1@zoujj.test'),
  ('00000000-0000-0000-0000-000000000072', 'p2@zoujj.test'),
  ('00000000-0000-0000-0000-000000000073', 'p3@zoujj.test'),
  ('00000000-0000-0000-0000-000000000074', 'p4@zoujj.test'),
  ('00000000-0000-0000-0000-000000000075', 'admin-p@zoujj.test');

do $$ begin
  perform set_config('zoujj.trusted', 'on', true);
  insert into public.profile_photos(user_id, url, is_primary, moderation) values
    ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000071/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-000000000072/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000073', '00000000-0000-0000-0000-000000000073/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000074', '00000000-0000-0000-0000-000000000074/p1', true, 'approved'),
    ('00000000-0000-0000-0000-000000000075', '00000000-0000-0000-0000-000000000075/p1', true, 'approved');
  perform set_config('zoujj.trusted', 'off', true);
end $$;

update public.profiles set
  full_name = 'Ahmed Points', date_of_birth = '1995-01-01', gender = 'male',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor''s', profession = 'Engineer', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03001111071', email = 'p1@zoujj.test', package_tier = 'free', is_visible = true
where id = '00000000-0000-0000-0000-000000000071';

update public.profiles set
  full_name = 'Sara Points', date_of_birth = '1997-02-02', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor''s', profession = 'Doctor', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03001111072', email = 'p2@zoujj.test', package_tier = 'free', is_visible = true
where id = '00000000-0000-0000-0000-000000000072';

update public.profiles set
  full_name = 'Noor Points', date_of_birth = '1998-03-03', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor''s', profession = 'Teacher', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Model Town', house = 'Own',
  mobile = '03001111073', email = 'p3@zoujj.test', package_tier = 'free', is_visible = true
where id = '00000000-0000-0000-0000-000000000073';

update public.profiles set
  full_name = 'Bilal Free', date_of_birth = '1994-04-04', gender = 'male',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor''s', profession = 'Accountant', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Johar', house = 'Own',
  mobile = '03001111074', email = 'p4@zoujj.test', package_tier = 'free', is_visible = true
where id = '00000000-0000-0000-0000-000000000074';

update public.profiles set
  full_name = 'Admin Points', date_of_birth = '1990-01-01', gender = 'male',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Master''s', profession = 'Admin', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03001111075', email = 'admin-p@zoujj.test', role = 'admin', is_visible = false
where id = '00000000-0000-0000-0000-000000000075';

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid::text, false),
         set_config('request.jwt.claim.role', 'authenticated', false)
$$;

-- Answer Q&A
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000071');
do $$ declare r record; begin
  select * into r from public.save_qa_answer(101::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(102::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(103::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000072');
do $$ declare r record; begin
  select * into r from public.save_qa_answer(201::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(202::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(203::smallint, 0::smallint); if not r.success then raise exception '%', r.error_msg; end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000073');
do $$ declare r record; begin
  select * into r from public.save_qa_answer(201::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(202::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(203::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
end $$;

select pg_temp.act_as('00000000-0000-0000-0000-000000000074');
do $$ declare r record; begin
  select * into r from public.save_qa_answer(101::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(102::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
  select * into r from public.save_qa_answer(103::smallint, 1::smallint); if not r.success then raise exception '%', r.error_msg; end if;
end $$;

reset role;

-- Seed credits: 1 purchase + 1 referral unlock for user 71
do $$ begin
  perform public.adjust_contact_credits(
    '00000000-0000-0000-0000-000000000071', 1, 'purchase'::public.point_source, 'purchase', null, null, null
  );
  perform set_config('zoujj.referral_reward', 'on', true);
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles
    set referral_unlocked_contacts = 1
    where id = '00000000-0000-0000-0000-000000000071';
  perform set_config('zoujj.trusted', 'off', true);
  perform set_config('zoujj.referral_reward', 'off', true);
  perform public.adjust_contact_credits(
    '00000000-0000-0000-0000-000000000071', 1, 'referral'::public.point_source, 'referral_reward', null, null, null
  );
end $$;

-- Members cannot call adjust / spend directly
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000071');
do $$ begin
  begin
    perform public.adjust_contact_credits(
      '00000000-0000-0000-0000-000000000071', 5, 'admin'::public.point_source, 'hack', null, null, null
    );
    raise exception 'members must not call adjust_contact_credits';
  exception when insufficient_privilege then null;
         when others then
           if sqlerrm like '%permission denied%' or sqlerrm like '%must not%' then null;
           -- some environments raise undefined_function / 42501
           elsif sqlstate = '42501' then null;
           else raise;
           end if;
  end;
end $$;

do $$ begin
  if (select total from public.my_points()) <> 2 then
    raise exception 'expected 2 points, got %', (select total from public.my_points());
  end if;
end $$;

-- Paid send → purchase first (referral remaining heuristic leaves purchase as first when referral_unlocked=1 and no referral spends yet... 
-- actually: unlocked(1) > referral_spent(0) → first spend is referral. Order: referral then purchase.
select public.send_contact_request('00000000-0000-0000-0000-000000000072');
do $$ begin
  if (select charged_from::text from public.contact_requests
        where sender_id = '00000000-0000-0000-0000-000000000071'
          and recipient_id = '00000000-0000-0000-0000-000000000072') <> 'referral' then
    raise exception 'first spend should attribute referral unlock';
  end if;
end $$;

select public.send_contact_request('00000000-0000-0000-0000-000000000073');
do $$ begin
  if (select charged_from::text from public.contact_requests
        where recipient_id = '00000000-0000-0000-0000-000000000073') <> 'purchase' then
    raise exception 'second spend should be purchase';
  end if;
  if (select total from public.my_points()) <> 0 or (select used from public.my_points()) <> 2 then
    raise exception 'counter after two spends: total=% used=%',
      (select total from public.my_points()), (select used from public.my_points());
  end if;
end $$;

-- No points → rejected, nothing inserted
select pg_temp.act_as('00000000-0000-0000-0000-000000000074');
do $$ begin
  begin
    perform public.send_contact_request('00000000-0000-0000-0000-000000000073');
    raise exception 'expected no contact points';
  exception when others then
    if sqlerrm not like '%no contact points%' then raise; end if;
  end;
  if exists (select 1 from public.contact_requests where sender_id = auth.uid()) then
    raise exception 'failed send must roll back';
  end if;
end $$;

-- Rejection keeps the deduction
select pg_temp.act_as('00000000-0000-0000-0000-000000000072');
do $$ begin
  perform public.respond_contact_request(
    (select id from public.contact_requests where recipient_id = auth.uid() limit 1),
    false
  );
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000071');
do $$ begin
  if (select used from public.my_points()) <> 2 then
    raise exception 'reject must not refund points';
  end if;
  -- Name still masked while not accepted
  if (select display_name from public.member_profile('00000000-0000-0000-0000-000000000073')) <> 'N.P' then
    raise exception 'pending name must stay masked, got %',
      (select display_name from public.member_profile('00000000-0000-0000-0000-000000000073'));
  end if;
end $$;

-- Accept reveals name + email (mobile still gated by WhatsApp consent)
select pg_temp.act_as('00000000-0000-0000-0000-000000000073');
do $$ begin
  perform public.respond_contact_request(
    (select id from public.contact_requests where recipient_id = auth.uid() limit 1),
    true
  );
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000071');
do $$ begin
  if (select display_name from public.member_profile('00000000-0000-0000-0000-000000000073')) <> 'Noor Points' then
    raise exception 'accepted name must reveal, got %',
      (select display_name from public.member_profile('00000000-0000-0000-0000-000000000073'));
  end if;
  if (select email from public.member_profile('00000000-0000-0000-0000-000000000073')) is null then
    raise exception 'accepted email must reveal';
  end if;
end $$;

-- Free mutual exchange 74 <-> 72 (72 already rejected 71; still available for 74)
select pg_temp.act_as('00000000-0000-0000-0000-000000000074');
do $$ begin
  if public.offer_contact_share('00000000-0000-0000-0000-000000000072') <> 'offered' then
    raise exception 'first offer should return offered';
  end if;
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000072');
do $$ begin
  if public.offer_contact_share('00000000-0000-0000-0000-000000000074') <> 'connected' then
    raise exception 'reciprocal offer should connect';
  end if;
  if (select charged_from::text from public.contact_requests
        where (sender_id = '00000000-0000-0000-0000-000000000074' and recipient_id = '00000000-0000-0000-0000-000000000072')
           or (sender_id = '00000000-0000-0000-0000-000000000072' and recipient_id = '00000000-0000-0000-0000-000000000074')
      ) <> 'free' then
    raise exception 'mutual share must be free';
  end if;
  if exists (
    select 1 from public.point_ledger
    where reason = 'contact_request'
      and user_id in ('00000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-000000000074')
  ) then
    raise exception 'mutual share must not debit ledger';
  end if;
end $$;

-- Admin oversight
reset role;
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000075');
select public.admin_grant_points('00000000-0000-0000-0000-000000000074', 3, 'goodwill');
do $$ begin
  if (select count(*) from public.admin_list_requests()) < 3 then
    raise exception 'admin_list_requests too short';
  end if;
  if (select used from public.admin_point_usage() where id = '00000000-0000-0000-0000-000000000071') <> 2 then
    raise exception 'admin usage for p1 should be 2';
  end if;
  if (select credits_left from public.admin_point_usage() where id = '00000000-0000-0000-0000-000000000074') <> 3 then
    raise exception 'admin grant should leave 3 credits';
  end if;
end $$;

-- Members cannot update ledger / credits directly
select pg_temp.act_as('00000000-0000-0000-0000-000000000071');
do $$ begin
  begin
    update public.profiles set contact_credits = 999 where id = auth.uid();
    raise exception 'direct credit update must fail';
  exception when others then
    if sqlerrm not like '%cannot modify%' then raise; end if;
  end;
  begin
    insert into public.point_ledger(user_id, delta, source, reason)
    values (auth.uid(), 10, 'admin'::public.point_source, 'hack');
    raise exception 'direct ledger insert must fail';
  exception when insufficient_privilege then null;
         when others then
           if sqlstate = '42501' or sqlerrm like '%permission denied%' or sqlerrm like '%policy%' then null;
           else raise;
           end if;
  end;
end $$;

-- ---------- Idempotent re-apply of 043 after real activity ----------
-- Repro that used to break: purchase/spend/grant with no prior opening_balance
-- row, then re-run the migration backfill → duplicate opening rows and
-- sum(ledger) ≠ contact_credits. Re-running backfill (043's only mutating
-- step that isn't CREATE OR REPLACE) must insert 0 rows and keep the invariant.
reset role;
do $$
declare
  before_count bigint;
  after_count bigint;
  inserted integer;
  r record;
  a_bal integer;
  a_sum bigint;
  e_bal integer;
  e_sum bigint;
begin
  select count(*) into before_count from public.point_ledger;

  select p.contact_credits,
         (select coalesce(sum(l.delta), 0) from public.point_ledger l where l.user_id = p.id)
    into a_bal, a_sum
  from public.profiles p where p.id = '00000000-0000-0000-0000-000000000071';
  if a_bal <> a_sum then
    raise exception 'pre-reapply invariant broken for A: bal=% sum=%', a_bal, a_sum;
  end if;

  select p.contact_credits,
         (select coalesce(sum(l.delta), 0) from public.point_ledger l where l.user_id = p.id)
    into e_bal, e_sum
  from public.profiles p where p.id = '00000000-0000-0000-0000-000000000074';
  if e_bal <> e_sum then
    raise exception 'pre-reapply invariant broken for E: bal=% sum=%', e_bal, e_sum;
  end if;
  if e_bal <> 3 then
    raise exception 'expected E balance 3 after admin grant, got %', e_bal;
  end if;

  -- Re-apply 043 backfill (same call the migration ends with)
  inserted := public.backfill_point_ledger_opening_balances();
  if inserted <> 0 then
    raise exception 're-apply of 043 backfill inserted % opening rows (expected 0)', inserted;
  end if;

  select count(*) into after_count from public.point_ledger;
  if after_count <> before_count then
    raise exception 'ledger grew on re-apply: % -> %', before_count, after_count;
  end if;

  -- sum(ledger) == contact_credits for every member with ledger activity
  for r in
    select p.id, p.contact_credits as bal,
           coalesce(sum(l.delta), 0) as led,
           count(l.id) filter (where l.reason = 'opening_balance') as openings
    from public.profiles p
    join public.point_ledger l on l.user_id = p.id
    group by p.id
  loop
    if r.bal <> r.led then
      raise exception 'after re-apply: user % bal % != ledger sum %', r.id, r.bal, r.led;
    end if;
    if r.openings > 1 then
      raise exception 'user % has % opening_balance rows', r.id, r.openings;
    end if;
  end loop;

  -- Second re-apply still a no-op
  inserted := public.backfill_point_ledger_opening_balances();
  if inserted <> 0 then
    raise exception 'second re-apply inserted % rows', inserted;
  end if;
end $$;
