insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000001','a@x'),('00000000-0000-0000-0000-000000000002','b@x'),
 ('00000000-0000-0000-0000-000000000003','c@x'),('00000000-0000-0000-0000-000000000004','d@x');
-- seed complete profiles as superuser
insert into profile_photos(user_id,url,is_primary) select id, id::text||'/k', true from profiles;
update profiles set full_name='Person '||right(id::text,1)||' Khan', date_of_birth='1995-05-05', gender=case when right(id::text,1) in ('1','3') then 'male'::gender_type else 'female' end,
  city='Lahore', area='DHA', education='BS', profession='Engineer', mobile='0300123456'||right(id::text,1);
update profiles set city='Karachi' where id='00000000-0000-0000-0000-000000000004';
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000005','e@x'); -- incomplete
create function pg_temp.as_user(n int) returns void language sql as $$
  select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000'||n,false), set_config('request.jwt.claim.role','authenticated',false) $$;
set role authenticated;
select pg_temp.as_user(1);
do $$ begin
  if (select count(*) from directory_page()) <> 3 then raise exception 'expected 3 (excl self + incomplete), got %', (select count(*) from directory_page()); end if;
  if (select count(*) from directory_page(p_city=>'karachi')) <> 1 then raise exception 'city filter'; end if;
  if (select count(*) from directory_page(p_age_min=>40)) <> 0 then raise exception 'age filter'; end if;
  if (select count(*) from profiles) <> 1 then raise exception 'raw profile rows leak'; end if;
  if (select full_name from member_profile('00000000-0000-0000-0000-000000000002')) is not null then raise exception 'name leaked'; end if;
  if (select mobile from member_profile('00000000-0000-0000-0000-000000000002')) is not null then raise exception 'mobile leaked'; end if;
  if (select display_name from member_profile('00000000-0000-0000-0000-000000000002')) <> 'P.2.K' then raise exception 'display name'; end if;
end $$;
-- keyset paging
do $$ declare c timestamptz; i uuid; begin
  select created_at, id into c, i from directory_page(p_limit=>2) order by created_at, id limit 1;
  if (select count(*) from directory_page(p_after_created=>c, p_after_id=>i, p_limit=>2)) <> 1 then raise exception 'keyset'; end if;
end $$;
-- block hides both directions
insert into blocks values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003');
select pg_temp.as_user(3);
do $$ begin if exists (select 1 from directory_page() where id='00000000-0000-0000-0000-000000000001') then raise exception 'block reverse'; end if; end $$;
-- request + accept reveals identity
select pg_temp.as_user(1);
select send_contact_request('00000000-0000-0000-0000-000000000002');
select pg_temp.as_user(2);
select respond_contact_request((select id from my_contact_requests() limit 1), true);
select pg_temp.as_user(1);
do $$ begin
  if (select mobile from member_profile('00000000-0000-0000-0000-000000000002')) is null then raise exception 'mobile not revealed'; end if;
  if (select email from member_profile('00000000-0000-0000-0000-000000000002')) <> 'b@x' then raise exception 'email not revealed'; end if;
end $$;
-- incomplete user is gated
select pg_temp.as_user(5);
do $$ begin perform * from directory_page(); raise exception 'gate missing'; exception when others then if sqlerrm <> 'profile incomplete' then raise; end if; end $$;
