-- One-time self-service payment unlocks unlimited simple requests; accepting one
-- shares phone numbers while managed profiles remain excluded.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000051', 'selfservice-admin@zoujj.test'),
  ('00000000-0000-0000-0000-000000000052', 'selfservice-member@zoujj.test'),
  ('00000000-0000-0000-0000-000000000053', 'selfservice-target@zoujj.test'),
  ('00000000-0000-0000-0000-000000000054', 'selfservice-managed@zoujj.test');

insert into public.profile_photos(user_id, url, is_primary, moderation) values
  ('00000000-0000-0000-0000-000000000052', 'selfservice/member', true, 'approved'),
  ('00000000-0000-0000-0000-000000000053', 'selfservice/target', true, 'approved');

update public.profiles set
  role = 'admin', full_name = 'Self Service Admin'
where id = '00000000-0000-0000-0000-000000000051';

update public.profiles set
  full_name = 'Self Service Member', date_of_birth = '1990-01-01', gender = 'male',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Engineer', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'DHA', house = 'Own',
  mobile = '03000000052', email = 'selfservice-member@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000052';

update public.profiles set
  full_name = 'Target Member', date_of_birth = '1995-01-01', gender = 'female',
  relationship = 'Myself', marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', province = 'Punjab',
  home_city = 'Lahore', city = 'Lahore', area = 'Gulberg', house = 'Own',
  mobile = '03000000053', email = 'selfservice-target@zoujj.test', is_visible = true
where id = '00000000-0000-0000-0000-000000000053';

update public.profiles set
  full_name = 'Managed Profile', date_of_birth = '1995-01-01', gender = 'female',
  marital_status = 'Never Married', religion = 'Islam', sect = 'Sunni',
  education = 'Bachelor', profession = 'Doctor', country = 'Pakistan', area = 'Gulberg',
  package_tier = 'gold_25k', is_admin_managed = true, is_profile_locked = true, is_visible = true
where id = '00000000-0000-0000-0000-000000000054';

create function pg_temp.self_service_as(uid uuid) returns void language sql as $$
  select
    set_config('request.jwt.claim.sub', uid::text, false),
    set_config('request.jwt.claim.role', 'authenticated', false);
$$;

set role authenticated;
select pg_temp.self_service_as('00000000-0000-0000-0000-000000000052');
do $$
begin
  if (select count(*) from public.packages where active and type = 'managed') <> 3 then
    raise exception 'managed package options should remain active';
  end if;
  if exists (
    select 1 from public.packages
    where active and type in ('diy_local', 'diy_intl') and label <> 'Self-Service'
  ) then raise exception 'legacy DIY bundles should be hidden'; end if;

  begin
    perform public.submit_payment_request(
      (select id from public.packages where label = 'Self-Service' and type = 'diy_local'),
      '00000000-0000-0000-0000-000000000052/self-service-proof.webp',
      null,
      false
    );
    raise exception 'self-service terms acknowledgement should be required';
  exception when others then
    if sqlerrm not like '%Self-Service terms must be accepted%' then raise; end if;
  end;
end $$;
select public.submit_payment_request(
  (select id from public.packages where label = 'Self-Service' and type = 'diy_local'),
  '00000000-0000-0000-0000-000000000052/self-service-proof.webp',
  null,
  true
);

select pg_temp.self_service_as('00000000-0000-0000-0000-000000000051');
select public.admin_review_payment(
  (select id from public.payment_transactions where user_id = '00000000-0000-0000-0000-000000000052'),
  true,
  'test approval'
);

do $$
begin
  if not (select self_service_paid from public.profiles where id = '00000000-0000-0000-0000-000000000052') then
    raise exception 'approved payment did not unlock self-service';
  end if;
  if (select contact_credits from public.profiles where id = '00000000-0000-0000-0000-000000000052') <> 0 then
    raise exception 'self-service should not be a contact-credit bundle';
  end if;
end $$;

select pg_temp.self_service_as('00000000-0000-0000-0000-000000000052');
do $$
begin
  begin
    update public.profiles set self_service_paid = false where id = auth.uid();
    raise exception 'member changed payment-controlled entitlement';
  exception when others then
    if sqlerrm not like '%cannot modify self_service_paid%' then raise; end if;
  end;
end $$;

select public.send_contact_request('00000000-0000-0000-0000-000000000053');
do $$
begin
  if not exists (
    select 1 from public.contact_requests
    where sender_id = '00000000-0000-0000-0000-000000000052'
      and recipient_id = '00000000-0000-0000-0000-000000000053'
      and self_service
  ) then raise exception 'self-service request marker missing'; end if;
end $$;

-- A self-service account cannot use the simple flow to reach managed profiles.
do $$
begin
  begin
    perform public.send_contact_request('00000000-0000-0000-0000-000000000054');
    raise exception 'managed profile should remain unavailable';
  exception when others then
    if sqlerrm not like '%not available%' then raise; end if;
  end;
end $$;

select pg_temp.self_service_as('00000000-0000-0000-0000-000000000053');
select public.respond_contact_request(
  (select id from public.contact_requests
   where sender_id = '00000000-0000-0000-0000-000000000052'),
  true
);

select pg_temp.self_service_as('00000000-0000-0000-0000-000000000052');
do $$
begin
  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000053')) <> '03000000053' then
    raise exception 'accepted self-service request did not share recipient number';
  end if;
end $$;

select pg_temp.self_service_as('00000000-0000-0000-0000-000000000053');
do $$
begin
  if (select mobile from public.member_profile('00000000-0000-0000-0000-000000000052')) <> '03000000052' then
    raise exception 'accepted self-service request did not share sender number';
  end if;
end $$;
reset role;

select 'M15 self-service tests passed';
