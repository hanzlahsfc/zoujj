-- Zoujj · Milestone 04 (reconciled with main): account status, photo moderation,
-- admin RPCs + audit, block/delete RPCs, token-bucket rate limiting.
-- Ported from milestone-04-admin's 005_admin.sql, adapted to preserve the
-- current 012/013/019/020 privacy + directory versions (is_visible, filters,
-- current_city, comments) instead of overwriting them.

-- ---------- account status ----------
create type account_status as enum ('active', 'suspended');
alter table public.profiles
  add column status account_status not null default 'active',
  add column suspended_reason text;

-- single guard for every privileged column (works whether or not M06 referral columns exist)
create or replace function public.guard_profile_privileged()
returns trigger language plpgsql as $$
declare
  k text;
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
begin
  -- trusted: service role, dashboard/migrations (postgres), or our own definer functions that opt in
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role' or current_setting('zoujj.trusted', true) = 'on'
     or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;
  foreach k in array array['role', 'is_vip', 'status', 'suspended_reason'] loop
    if (o -> k) is distinct from (n -> k) then raise exception 'cannot modify %', k; end if;
  end loop;
  foreach k in array array['referral_code', 'referral_unlocked_contacts', 'contact_points'] loop
    if (o -> k) is distinct from (n -> k) and current_setting('zoujj.referral_reward', true) is distinct from 'on' then
      raise exception 'cannot modify %', k;
    end if;
  end loop;
  return new;
end $$;

-- suspended members are treated like incomplete: gated out of every member RPC
create or replace function public.require_complete_profile()
returns void language plpgsql stable security definer set search_path = '' as $$
declare p record;
begin
  select is_complete, status into p from public.profiles where id = auth.uid();
  if p.status = 'suspended' then raise exception 'account suspended' using errcode = 'P0001'; end if;
  if not coalesce(p.is_complete, false) then
    raise exception 'profile incomplete' using errcode = 'P0001', hint = 'complete_profile';
  end if;
end $$;

-- directory/profile also hide suspended + member-hidden profiles from others
create or replace function public.is_visible_member(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_id and is_complete and is_visible and status = 'active' and role = 'member')
$$;

-- ---------- photo moderation ----------
create type moderation_state as enum ('pending', 'approved', 'rejected');
alter table public.profile_photos add column moderation moderation_state not null default 'pending';

update public.profile_photos set moderation = 'approved';
create index profile_photos_moderation_idx on public.profile_photos(created_at) where moderation = 'pending';

-- members cannot self-approve
create or replace function public.guard_photo_moderation()
returns trigger language plpgsql as $$
begin
  if new.moderation is distinct from old.moderation
     and coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     and current_user not in ('postgres', 'supabase_admin')
     and current_setting('zoujj.trusted', true) is distinct from 'on' then
    raise exception 'cannot modify moderation';
  end if;
  return new;
end $$;
create trigger guard_photo_moderation before update on public.profile_photos
  for each row execute function public.guard_photo_moderation();

-- admin may delete any photo object (moderation / account removal)
create policy "photos bucket: admin delete" on storage.objects for delete to authenticated
  using (bucket_id in ('photos', 'photos-blur') and public.is_admin());
create policy "photos-blur bucket: admin read" on storage.objects for select to authenticated
  using (bucket_id = 'photos-blur' and public.is_admin());

-- ---------- rate limiting (token bucket) ----------
create table public.rate_limits (
  key text primary key,
  tokens double precision not null,
  updated_at timestamptz not null default now()
);
alter table public.rate_limits enable row level security; -- no policies: only definer functions touch it

-- returns true when a token was consumed; raises 'rate limit' when p_raise and empty
create or replace function public.rate_limit(p_key text, p_capacity int, p_refill_per_min double precision, p_raise boolean default true)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  t double precision;
begin
  insert into public.rate_limits as r (key, tokens, updated_at) values (p_key, p_capacity, now())
  on conflict (key) do update
    set tokens = least(p_capacity, r.tokens + extract(epoch from (now() - r.updated_at)) / 60.0 * p_refill_per_min),
        updated_at = now()
  returning tokens into t;
  if t < 1 then
    if p_raise then raise exception 'rate limit exceeded' using errcode = 'P0001'; end if;
    return false;
  end if;
  update public.rate_limits set tokens = tokens - 1 where key = p_key;
  return true;
end $$;
revoke execute on function public.rate_limit(text, int, double precision, boolean) from public, anon, authenticated;

-- per-user mutation limiter usable by members (key is namespaced to the caller)
create or replace function public.rate_limit_me(p_action text, p_capacity int default 20, p_refill_per_min double precision default 10)
returns boolean language sql volatile security definer set search_path = '' as $$
  select public.rate_limit('u:' || coalesce(auth.uid()::text, 'anon') || ':' || p_action, p_capacity, p_refill_per_min, true)
$$;

-- auth limiter keyed by client IP, called by the Next server before sign-in/sign-up
create or replace function public.rate_limit_auth(p_ip text, p_action text)
returns boolean language sql volatile security definer set search_path = '' as $$
  select public.rate_limit('ip:' || left(coalesce(p_ip, '?'), 64) || ':' || p_action, 10, 2, false)
$$;
grant execute on function public.rate_limit_auth(text, text) to anon, authenticated;

-- wrap member mutations with the limiter (current version + is_visible_member incl. status)
create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); rid uuid;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_request', 10, 2);
  if p_recipient = me then raise exception 'cannot request yourself'; end if;
  if public.is_blocked(me, p_recipient) or not public.is_visible_member(p_recipient) then raise exception 'not available'; end if;
  if exists (select 1 from public.contact_requests where
      (sender_id = me and recipient_id = p_recipient) or (sender_id = p_recipient and recipient_id = me)) then
    raise exception 'request already exists';
  end if;
  insert into public.contact_requests (sender_id, recipient_id) values (me, p_recipient) returning id into rid;
  insert into public.events (user_id, event_type, target_id) values (me, 'contact_request.sent', p_recipient);
  return rid;
end $$;

-- ---------- blocking (RPCs so blocks get rate-limited + audit-logged) ----------
create or replace function public.block_member(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.rate_limit_me('block', 20, 5);
  if p_id = auth.uid() then raise exception 'cannot block yourself'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), p_id) on conflict do nothing;
  insert into public.events (user_id, event_type, target_id) values (auth.uid(), 'member.block', p_id);
end $$;

create or replace function public.unblock_member(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = p_id;
  insert into public.events (user_id, event_type, target_id) values (auth.uid(), 'member.unblock', p_id);
end $$;

-- ---------- account deletion ----------
-- App removes storage objects first (Storage API), then calls this. Cascades from auth.users.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  insert into public.events (user_id, event_type, target_id) values (null, 'account.self_delete', me);
  delete from auth.users where id = me;
end $$;

-- ---------- admin ----------
create or replace function public.assert_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
end $$;

create or replace function public.admin_log(p_type text, p_target uuid, p_meta jsonb default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.events (user_id, event_type, target_id, meta) values (auth.uid(), p_type, p_target, p_meta)
$$;
revoke execute on function public.admin_log(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.admin_users(p_search text default null, p_status text default null, p_limit int default 25, p_offset int default 0)
returns table (id uuid, email text, full_name text, city text, gender gender_type, role user_role, status account_status,
               is_complete boolean, photos int, created_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select p.id, u.email::text, p.full_name, p.city, p.gender, p.role, p.status, p.is_complete,
         (select count(*)::int from public.profile_photos ph where ph.user_id = p.id), p.created_at,
         count(*) over ()
  from public.profiles p join auth.users u on u.id = p.id
  where (p_search is null or p_search = '' or u.email ilike '%' || p_search || '%' or p.full_name ilike '%' || p_search || '%'
         or p.mobile ilike '%' || p_search || '%' or p.id::text = p_search)
    and (p_status is null or p_status = '' or
         (p_status = 'suspended' and p.status = 'suspended') or
         (p_status = 'incomplete' and not p.is_complete) or
         (p_status = 'complete' and p.is_complete) or
         (p_status = 'admin' and p.role = 'admin'))
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create or replace function public.admin_user_detail(p_id uuid)
returns table (id uuid, email text, last_sign_in_at timestamptz, profile jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  perform public.admin_log('admin.view_user', p_id);
  return query select p.id, u.email::text, u.last_sign_in_at, to_jsonb(p)
    from public.profiles p join auth.users u on u.id = p.id where p.id = p_id;
end $$;

create or replace function public.admin_set_status(p_id uuid, p_status account_status, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_id = auth.uid() then raise exception 'cannot change your own status'; end if;
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set status = p_status,
    suspended_reason = case when p_status = 'suspended' then left(p_reason, 300) end
    where id = p_id;
  perform set_config('zoujj.trusted', 'off', true);
  perform public.admin_log('admin.' || case when p_status = 'suspended' then 'suspend' else 'reinstate' end, p_id,
    jsonb_build_object('reason', p_reason));
end $$;

-- admin edits to a member's profile fields (moderation of text)
create or replace function public.admin_update_profile(p_id uuid, p_fields jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  update public.profiles set
    full_name = coalesce(p_fields ->> 'full_name', full_name),
    city = coalesce(p_fields ->> 'city', city),
    area = coalesce(p_fields ->> 'area', area),
    bio = case when p_fields ? 'bio' then nullif(p_fields ->> 'bio', '') else bio end
  where id = p_id;
  perform public.admin_log('admin.edit_profile', p_id, p_fields);
end $$;

create or replace function public.admin_delete_user(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_id = auth.uid() then raise exception 'cannot delete yourself'; end if;
  perform public.admin_log('admin.delete_user', p_id,
    (select jsonb_build_object('email', u.email) from auth.users u where u.id = p_id));
  delete from auth.users where id = p_id;
end $$;

create or replace function public.admin_photo_queue(p_limit int default 30)
returns table (id uuid, user_id uuid, url text, display_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query select ph.id, ph.user_id, ph.url, public.first_name(p.full_name), ph.created_at
    from public.profile_photos ph join public.profiles p on p.id = ph.user_id
    where ph.moderation = 'pending' order by ph.created_at limit least(p_limit, 100);
end $$;

-- approve → approved; reject → row deleted (app removes files), primary promoted by trigger
create or replace function public.admin_moderate_photo(p_photo uuid, p_approve boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare k text; owner uuid;
begin
  perform public.assert_admin();
  select url, user_id into k, owner from public.profile_photos where id = p_photo;
  if k is null then raise exception 'photo not found'; end if;
  if p_approve then
    perform set_config('zoujj.trusted', 'on', true);
    update public.profile_photos set moderation = 'approved' where id = p_photo;
    perform set_config('zoujj.trusted', 'off', true);
  else
    delete from public.profile_photos where id = p_photo;
  end if;
  perform public.admin_log('admin.photo_' || case when p_approve then 'approve' else 'reject' end, owner,
    jsonb_build_object('photo', p_photo));
  return k;
end $$;

create or replace function public.admin_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'members', (select count(*) from public.profiles),
    'complete', (select count(*) from public.profiles where is_complete),
    'suspended', (select count(*) from public.profiles where status = 'suspended'),
    'male', (select count(*) from public.profiles where gender = 'male'),
    'female', (select count(*) from public.profiles where gender = 'female'),
    'signups_today', (select count(*) from public.profiles where created_at >= date_trunc('day', now())),
    'signups_7d', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'signups_30d', (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    'photos_pending', (select count(*) from public.profile_photos where moderation = 'pending'),
    'requests_total', (select count(*) from public.contact_requests),
    'requests_accepted', (select count(*) from public.contact_requests where status = 'accepted'),
    'blocks', (select count(*) from public.blocks),
    'signups_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'n', n) order by d), '[]'::jsonb) from (
        select date_trunc('day', created_at)::date d, count(*) n from public.profiles
        where created_at >= now() - interval '14 days' group by 1) s)
  );
end $$;

create or replace function public.admin_events(p_type text default null, p_limit int default 50, p_before bigint default null)
returns table (id bigint, user_id uuid, actor_email text, event_type text, target_id uuid, meta jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query select e.id, e.user_id, u.email::text, e.event_type, e.target_id, e.meta, e.created_at
    from public.events e left join auth.users u on u.id = e.user_id
    where (p_type is null or p_type = '' or e.event_type like p_type || '%')
      and (p_before is null or e.id < p_before)
    order by e.id desc limit least(p_limit, 200);
end $$;

-- members' own event inserts are limited to their own non-admin events
drop policy if exists "events: own insert" on public.events;
create policy "events: own insert" on public.events for insert
  with check (auth.uid() = user_id and event_type not like 'admin.%');

-- ---------- reconcile current member functions with status + moderation ----------

-- directory_page: 020 signature (all filters + p_overseas + current_city) + hide suspended
drop function if exists public.directory_page(text, int, int, gender_type, text, text, text, text, boolean, timestamptz, uuid, int);
create or replace function public.directory_page(
  p_city text default null,
  p_age_min int default null,
  p_age_max int default null,
  p_gender gender_type default null,
  p_marital_status text default null,
  p_education text default null,
  p_profession text default null,
  p_sect text default null,
  p_overseas boolean default false,
  p_after_created timestamptz default null,
  p_after_id uuid default null,
  p_limit int default 12
) returns table (
  id uuid, display_name text, city text, current_city text, area text, age int, gender gender_type,
  profession text, education text, photo_key text, photo_privacy text, connected boolean, created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform public.require_complete_profile();
  return query
  select p.id, public.first_name(p.full_name), p.city, coalesce(p.current_city_abroad, p.city), p.area,
         extract(year from age(p.date_of_birth))::int,
         p.gender, p.profession, p.education,
         (select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.is_primary and ph.moderation <> 'rejected'),
         p.photo_privacy, public.is_connected(me, p.id), p.created_at
  from public.profiles p
  where p.id <> me
    and p.is_complete
    and p.is_visible
    and p.status = 'active'
    and p.role = 'member'
    and not public.is_blocked(me, p.id)
    and (p_city is null or regexp_replace(coalesce(p.city, ''), '\s*\((Provincial )?Capital\)$', '', 'i') ilike
         regexp_replace(regexp_replace(p_city, '([%_\\])', '\\\1', 'g'), '\s*\((Provincial )?Capital\)$', '', 'i'))
    and (not p_overseas or p.country <> 'Pakistan')
    and (p_gender is null or p.gender = p_gender)
    and (p_age_min is null or p.date_of_birth <= (current_date - make_interval(years => p_age_min)))
    and (p_age_max is null or p.date_of_birth > (current_date - make_interval(years => p_age_max + 1)))
    and (p_marital_status is null or p.marital_status = p_marital_status)
    and (p_education is null or p.education = p_education)
    and (p_profession is null or p.profession = p_profession)
    and (p_sect is null or p.sect = p_sect)
    and (p_after_created is null or (p.created_at, p.id) < (p_after_created, p_after_id))
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;

-- member_profile: 020 signature (current_city + comments, no caste) + hide suspended + skip rejected photos
drop function if exists public.member_profile(uuid);
create or replace function public.member_profile(p_id uuid)
returns table (
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender gender_type, religion text, sect text,
  marital_status text, height_cm smallint, education text, profession text,
  comments text, bio text, photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status request_status, request_outgoing boolean
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  ok boolean;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;
  ok := public.is_connected(me, p_id);
  return query
  select p.id, public.first_name(p.full_name),
         case when ok then p.full_name end,
         case when ok then p.mobile end,
         case when ok then p.email end,
         p.city, coalesce(p.current_city_abroad, p.city), p.area,
         extract(year from age(p.date_of_birth))::int, p.gender,
         p.religion, p.sect, p.marital_status, p.height_cm, p.education, p.profession,
         p.comments, p.bio,
         array(select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.moderation <> 'rejected' order by ph.is_primary desc, ph.sort_order),
         p.photo_privacy, ok, r.id, r.status, r.sender_id = me
  from public.profiles p
  left join lateral (
    select cr.* from public.contact_requests cr
    where (cr.sender_id = me and cr.recipient_id = p.id) or (cr.sender_id = p.id and cr.recipient_id = me)
    order by cr.created_at desc limit 1
  ) r on true
  where p.id = p_id and p.is_complete and (p.role = 'member' or p.id = me)
    and (p.is_visible or ok or p.id = me)
    and (p.status = 'active' or p.id = me);
end $$;
