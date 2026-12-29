-- Zoujj: event-wise profiles (Gulshan Ravi 27 Dec and later events).
--
-- IMPORTANT NAMING NOTE
--   The contract calls the new table `events`, but public.events already exists
--   in this database since 001 as the activity/audit log (bigint id, user_id,
--   event_type, target_id, meta). That table is written to by app code AND by
--   many live SECURITY DEFINER functions (admin_log, send_contact_request,
--   respond_contact_request, etc.). Renaming it here without rewriting every
--   one of those functions would break audit logging and the request flows.
--   Therefore the new event table is created as public.zoujj_events and
--   profiles.event_id references it. All member/admin access goes through the
--   RPCs below, so the internal table name is not part of the RPC contract.
--
-- What this migration does
--   1. Creates public.zoujj_events (the event model from the spec) and
--      profiles.event_id, with indexes on profiles.event_id and the slug.
--   2. Guards profiles.event_id so members cannot leave their event or switch
--      events; a null (new signup) profile may only join an event whose
--      registration is open. Service role / trusted definer paths are allowed.
--   3. Replaces directory_page, member_profile and send_contact_request with
--      event-scoped versions. Every existing visibility, moderation, blocking,
--      suspension, shortlist, tier, QA and rate-limit rule is preserved from
--      migrations 040, 054 and 043 respectively.
--   4. Adds event_by_slug, admin_events_list, admin_event_upsert,
--      admin_event_applicants and admin_event_move_to_main.
--
-- Safe to re-run.

begin;

-- ---------- 1. events table + profiles.event_id ----------

create table if not exists public.zoujj_events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  city text not null,
  venue text not null,
  event_date date not null,
  time_label text,
  description text,
  contact_limit int not null default 5,
  registration_open boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists zoujj_events_slug_idx on public.zoujj_events(slug);

alter table public.zoujj_events enable row level security;
alter table public.zoujj_events force row level security;

drop policy if exists "zoujj_events: admin read" on public.zoujj_events;
create policy "zoujj_events: admin read" on public.zoujj_events
  for select to authenticated using (public.is_admin());

-- Event rows are public information (name, date, venue). Members read their own
-- event row in the lounge to show the event banner, so any signed-in member may
-- select. Writes stay with service_role and the admin RPCs only.
drop policy if exists "zoujj_events: member read" on public.zoujj_events;
create policy "zoujj_events: member read" on public.zoujj_events
  for select to authenticated using (true);

revoke all on table public.zoujj_events from public, anon, authenticated;
grant select on table public.zoujj_events to authenticated;
grant all on table public.zoujj_events to service_role;

alter table public.profiles
  add column if not exists event_id uuid references public.zoujj_events(id) on delete set null;

create index if not exists profiles_event_id_idx on public.profiles(event_id);

-- Helper used by the profile guard: an untrusted member path may only join an
-- event that is currently accepting registrations.
create or replace function public.event_registration_open(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.zoujj_events e
    where e.id = p_event and e.registration_open
  )
$$;
revoke execute on function public.event_registration_open(uuid) from public, anon;
grant execute on function public.event_registration_open(uuid) to authenticated, service_role;

-- Guard: exact 041 version (038 + 041 additions) plus event_id protection.
-- Members cannot change event_id once set, cannot move themselves to main
-- (null), and cannot join a closed/unknown event. A profile with event_id null
-- (new signup or main member) may set it only to an open event.
create or replace function public.guard_profile_privileged()
returns trigger language plpgsql as $$
declare
  k text;
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
begin
  if coalesce(new.is_admin_managed, false) then
    new.email_2fa := false;
  end if;

  if coalesce(auth.jwt() ->> 'role', '') = 'service_role'
     or current_setting('zoujj.trusted', true) = 'on'
     or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'UPDATE' and (coalesce(old.is_profile_locked, false) or coalesce(old.is_admin_managed, false)) then
    raise exception 'PROFILE_LOCKED: This profile is managed by the ZOUJJ team and cannot be edited.'
      using errcode = '42501';
  end if;

  foreach k in array array[
    'role', 'is_vip', 'status', 'suspended_reason',
    'package_tier', 'is_admin_managed', 'is_profile_locked',
    'referred_by_mobile', 'contact_credits'
  ] loop
    if (o -> k) is distinct from (n -> k) then
      raise exception 'cannot modify %', k;
    end if;
  end loop;

  foreach k in array array['referral_code', 'referral_unlocked_contacts', 'contact_points'] loop
    if (o -> k) is distinct from (n -> k) and current_setting('zoujj.referral_reward', true) is distinct from 'on' then
      raise exception 'cannot modify %', k;
    end if;
  end loop;

  if (o -> 'event_id') is distinct from (n -> 'event_id') then
    if old.event_id is null and new.event_id is not null then
      if not public.event_registration_open(new.event_id) then
        raise exception 'event registration closed' using errcode = '42501';
      end if;
    else
      raise exception 'cannot modify %', 'event_id';
    end if;
  end if;

  return new;
end $$;

-- ---------- 2. directory_page: event-scoped (from 040) ----------

drop function if exists public.directory_page(text, int, int, public.gender_type, text, text, text, text, boolean, timestamptz, uuid, int);
create or replace function public.directory_page(
  p_city text default null,
  p_age_min int default null,
  p_age_max int default null,
  p_gender public.gender_type default null,
  p_marital_status text default null,
  p_education text default null,
  p_profession text default null,
  p_sect text default null,
  p_overseas boolean default false,
  p_after_created timestamptz default null,
  p_after_id uuid default null,
  p_limit int default 12
) returns table(
  id uuid, display_name text, city text, current_city text, area text, age int,
  gender public.gender_type, profession text, education text, photo_key text,
  photo_privacy text, connected boolean, created_at timestamptz, package_tier public.package_tier
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_is_managed boolean;
  v_me_event uuid;
begin
  perform public.require_complete_profile();
  v_is_managed := public.is_viewer_admin_managed(me);
  select p.event_id into v_me_event from public.profiles p where p.id = me;

  return query
  select
    p.id,
    public.masked_name(p.full_name),
    p.city,
    coalesce(p.current_city_abroad, p.city),
    p.area,
    extract(year from age(p.date_of_birth))::int,
    p.gender,
    p.profession,
    p.education,
    public.member_visible_primary_photo_url(p.id),
    p.photo_privacy,
    public.is_connected(me, p.id),
    p.created_at,
    p.package_tier
  from public.profiles p
  where p.id <> me
    and p.is_complete
    and p.status = 'active'
    and p.role = 'member'
    and p.event_id is not distinct from v_me_event
    and not public.is_blocked(me, p.id)
    and (
      case
        when v_is_managed then exists (
          select 1 from public.managed_shortlists ms
          where ms.managed_user_id = me and ms.candidate_id = p.id
        ) and (p.is_visible or p.is_admin_managed)
        else p.is_visible
      end
    )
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
revoke execute on function public.directory_page(text, int, int, public.gender_type, text, text, text, text, boolean, timestamptz, uuid, int) from public, anon;
grant execute on function public.directory_page(text, int, int, public.gender_type, text, text, text, text, boolean, timestamptz, uuid, int) to authenticated, service_role;

-- ---------- 3. member_profile: event-scoped + returns event_id (from 054) ----------

drop function if exists public.member_profile(uuid);
create function public.member_profile(p_id uuid)
returns table(
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender public.gender_type,
  religion text, sect text, marital_status text, height_cm smallint,
  education text, profession text, comments text, bio text,
  photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status public.request_status, request_outgoing boolean,
  package_tier public.package_tier,
  marriage_timeline text, house_years smallint, city_years smallint,
  monthly_income text, house_size text,
  brothers smallint, sisters smallint,
  brothers_married smallint, sisters_married smallint,
  children_details text, children_count smallint, home_city text,
  event_id uuid, is_admin_managed boolean
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_is_managed boolean;
  v_shortlisted boolean := false;
  ok boolean;
  wa_ok boolean;
  v_me_event uuid;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;

  select p.event_id into v_me_event from public.profiles p where p.id = me;

  v_is_managed := public.is_viewer_admin_managed(me);
  if v_is_managed and p_id <> me then
    select exists (
      select 1 from public.managed_shortlists ms
      where ms.managed_user_id = me and ms.candidate_id = p_id
    ) into v_shortlisted;
    if not v_shortlisted then return; end if;
  end if;

  ok := public.is_connected(me, p_id);
  wa_ok := public.is_whatsapp_mutually_approved(me, p_id);

  return query
  select
    p.id,
    public.member_visible_name(p.full_name, p.id = me, ok),
    case
      when p.id = me then p.full_name
      when ok and public.reveal_full_name_when_connected() then p.full_name
      else null
    end,
    case when wa_ok and not p.is_admin_managed then p.mobile end,
    case when ok and not p.is_admin_managed then p.email end,
    p.city,
    coalesce(p.current_city_abroad, p.city),
    p.area,
    extract(year from age(p.date_of_birth))::int,
    p.gender,
    p.religion,
    p.sect,
    p.marital_status,
    p.height_cm,
    p.education,
    p.profession,
    p.comments,
    p.bio,
    case
      when p.id = me then coalesce(
        array(
          select ph.url from public.profile_photos ph
          where ph.user_id = p.id and ph.moderation = 'approved'
          order by ph.is_primary desc, ph.sort_order
        ),
        '{}'::text[]
      )
      else public.member_visible_photo_urls(p.id)
    end,
    p.photo_privacy,
    ok,
    r.id,
    r.status,
    r.sender_id = me,
    p.package_tier,
    p.marriage_timeline,
    p.house_years,
    p.city_years,
    p.monthly_income,
    p.house_size,
    p.brothers,
    p.sisters,
    p.brothers_married,
    p.sisters_married,
    p.children_details,
    p.children_count,
    p.home_city,
    p.event_id,
    coalesce(p.is_admin_managed, false)
  from public.profiles p
  left join lateral (
    select cr.* from public.contact_requests cr
    where (
      (cr.sender_id = me and cr.recipient_id = p.id)
      or (
        cr.sender_id = p.id
        and cr.recipient_id = me
        and cr.status::text not in ('pending_admin', 'admin_rejected')
      )
    )
    order by cr.created_at desc limit 1
  ) r on true
  where p.id = p_id
    and p.is_complete
    and (p.role = 'member' or p.id = me)
    and p.event_id is not distinct from v_me_event
    and (p.is_visible or ok or p.id = me or (v_shortlisted and p.is_admin_managed))
    and (p.status = 'active' or p.id = me);
end $$;
revoke execute on function public.member_profile(uuid) from public, anon;
grant execute on function public.member_profile(uuid) to authenticated, service_role;

-- ---------- 4. send_contact_request: same-event + event contact limit (from 043) ----------

create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_p record;
  rec_p record;
  v_status public.request_status;
  rid uuid;
  free_share boolean := false;
  v_use_event_quota boolean := false;
  v_event_limit int;
  v_event_used int;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_request', 10, 2);

  if p_recipient = me then
    raise exception 'cannot request yourself';
  end if;

  select p.id, p.package_tier, p.is_admin_managed, p.gender, p.contact_credits, p.event_id into me_p
  from public.profiles p where p.id = me;

  if me_p.is_admin_managed and not exists (
    select 1 from public.managed_shortlists ms
    where ms.managed_user_id = me and ms.candidate_id = p_recipient
  ) then
    raise exception 'not available';
  end if;

  select p.id, p.package_tier, p.is_admin_managed, p.is_complete, p.is_visible, p.status, p.role, p.gender, p.event_id
  into rec_p
  from public.profiles p where p.id = p_recipient;

  if rec_p.id is null
     or public.is_blocked(me, p_recipient)
     or not rec_p.is_complete
     or rec_p.status <> 'active'
     or rec_p.role <> 'member'
     or (not rec_p.is_visible and not (me_p.is_admin_managed and rec_p.is_admin_managed))
     or me_p.event_id is distinct from rec_p.event_id
  then
    raise exception 'not available';
  end if;

  if me_p.gender is null or rec_p.gender is null or me_p.gender = rec_p.gender then
    raise exception 'OPPOSITE_GENDER_REQUIRED'
      using errcode = 'P0001', hint = 'opposite_gender_only';
  end if;

  if public.package_tier_rank(me_p.package_tier) < public.package_tier_rank(rec_p.package_tier) then
    raise exception 'TIER_UPGRADE_REQUIRED:%', rec_p.package_tier
      using errcode = 'P0001', hint = 'upgrade_package';
  end if;

  if me_p.package_tier <> rec_p.package_tier then
    raise exception 'TIER_MISMATCH:%:%', me_p.package_tier, rec_p.package_tier
      using errcode = 'P0001', hint = 'same_tier_only';
  end if;

  if public.is_big_package_tier(me_p.package_tier) or me_p.is_admin_managed then
    raise exception 'BIG_PACKAGE_ADMIN_ONLY'
      using errcode = 'P0001', hint = 'admin_sends_requests';
  end if;

  if not public.member_has_answered_all_qa(me) then
    raise exception 'answer compatibility questions first';
  end if;

  if exists (
    select 1 from public.contact_requests
    where (sender_id = me and recipient_id = p_recipient)
       or (sender_id = p_recipient and recipient_id = me)
  ) then
    raise exception 'request already exists';
  end if;

  -- Free when the other member already offered to share voluntarily.
  select exists (
    select 1 from public.contact_shares s where s.from_id = p_recipient and s.to_id = me
  ) into free_share;

  -- Paid package credits keep the existing rules unchanged. For an event member
  -- with zero credits, the event's contact_limit applies instead (outgoing
  -- requests not admin_rejected/rejected). Event limit does NOT apply while the
  -- member still has paid credits to spend.
  if not free_share then
    if coalesce(me_p.contact_credits, 0) >= 1 then
      null;
    elsif me_p.event_id is not null then
      -- Serialize quota checks per sender.
      perform 1 from public.profiles p where p.id = me for update;
      select e.contact_limit into v_event_limit
      from public.zoujj_events e where e.id = me_p.event_id;
      select count(*)::int into v_event_used
      from public.contact_requests cr
      where cr.sender_id = me
        and cr.status::text not in ('admin_rejected', 'rejected');
      if coalesce(v_event_limit, 0) <= 0 or coalesce(v_event_used, 0) >= v_event_limit then
        raise exception 'event contact limit reached'
          using errcode = 'P0001', hint = 'event_contact_limit';
      end if;
      v_use_event_quota := true;
    else
      raise exception 'no contact points' using errcode = 'P0001';
    end if;
  end if;

  v_status := case
    when public.is_big_package_tier(rec_p.package_tier) then 'pending_admin'::public.request_status
    else 'pending'::public.request_status
  end;

  insert into public.contact_requests (sender_id, recipient_id, status, charged_from)
  values (
    me, p_recipient, v_status,
    case when free_share or v_use_event_quota then 'free'::public.point_source else null end
  )
  returning id into rid;

  if free_share then
    insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.sent', p_recipient,
            jsonb_build_object('request_id', rid, 'charged_from', 'free', 'via', 'reciprocal_share'));
  elsif v_use_event_quota then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me, 'contact_request.sent', p_recipient,
      jsonb_build_object(
        'request_id', rid,
        'charged_from', 'free',
        'via', 'event_quota',
        'event_id', me_p.event_id,
        'event_used', v_event_used + 1,
        'event_limit', v_event_limit
      )
    );
  else
    perform public.spend_contact_credit(me, rid);
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me,
      case when v_status::text = 'pending_admin' then 'contact_request.pending_admin' else 'contact_request.sent' end,
      p_recipient,
      jsonb_build_object(
        'request_id', rid,
        'sender_tier', me_p.package_tier,
        'recipient_tier', rec_p.package_tier
      )
    );
  end if;

  if rec_p.is_admin_managed then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me,
      'managed_account.request_alert',
      p_recipient,
      jsonb_build_object('request_id', rid, 'status', v_status, 'event', 'request_received')
    );
  end if;

  return rid;
end $$;
revoke execute on function public.send_contact_request(uuid) from public, anon;
grant execute on function public.send_contact_request(uuid) to authenticated, service_role;

-- ---------- 5. Event RPCs ----------

create or replace function public.event_by_slug(p_slug text)
returns table (
  id uuid, slug text, name text, city text, venue text, event_date date,
  time_label text, description text, contact_limit int, registration_open boolean,
  created_by uuid, created_at timestamptz, updated_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select
    e.id, e.slug, e.name, e.city, e.venue, e.event_date,
    e.time_label, e.description, e.contact_limit, e.registration_open,
    e.created_by, e.created_at, e.updated_at
  from public.zoujj_events e
  where e.slug = lower(btrim(coalesce(p_slug, '')))
  limit 1
$$;
revoke execute on function public.event_by_slug(text) from public;
grant execute on function public.event_by_slug(text) to anon, authenticated, service_role;

create or replace function public.admin_events_list()
returns table (
  id uuid, slug text, name text, city text, venue text, event_date date,
  time_label text, description text, contact_limit int, registration_open boolean,
  created_by uuid, created_at timestamptz, updated_at timestamptz,
  applicant_count bigint
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select
      e.id, e.slug, e.name, e.city, e.venue, e.event_date,
      e.time_label, e.description, e.contact_limit, e.registration_open,
      e.created_by, e.created_at, e.updated_at,
      (select count(*) from public.profiles p where p.event_id = e.id) as applicant_count
    from public.zoujj_events e
    order by e.event_date desc, e.created_at desc;
end $$;
revoke execute on function public.admin_events_list() from public, anon;
grant execute on function public.admin_events_list() to authenticated, service_role;

create or replace function public.admin_event_upsert(
  p_id uuid default null,
  p_slug text default null,
  p_name text default null,
  p_city text default null,
  p_venue text default null,
  p_event_date date default null,
  p_time_label text default null,
  p_description text default null,
  p_contact_limit int default 5,
  p_registration_open boolean default true
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_city text := nullif(btrim(coalesce(p_city, '')), '');
  v_venue text := nullif(btrim(coalesce(p_venue, '')), '');
  v_time_label text := nullif(btrim(coalesce(p_time_label, '')), '');
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
begin
  perform public.assert_admin();

  if v_slug = '' then
    raise exception 'slug required' using errcode = '22023';
  end if;
  if v_name is null then
    raise exception 'name required' using errcode = '22023';
  end if;
  if v_city is null then
    raise exception 'city required' using errcode = '22023';
  end if;
  if v_venue is null then
    raise exception 'venue required' using errcode = '22023';
  end if;
  if p_event_date is null then
    raise exception 'event_date required' using errcode = '22023';
  end if;
  if p_contact_limit is null or p_contact_limit < 1 then
    raise exception 'contact_limit must be at least 1' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.zoujj_events (
      slug, name, city, venue, event_date, time_label, description,
      contact_limit, registration_open, created_by
    ) values (
      v_slug, v_name, v_city, v_venue, p_event_date, v_time_label, v_description,
      p_contact_limit, coalesce(p_registration_open, true), auth.uid()
    )
    returning id into v_id;
    perform public.admin_log('admin.event_create', null,
      jsonb_build_object('event_id', v_id, 'slug', v_slug));
  else
    update public.zoujj_events e
    set slug = v_slug,
        name = v_name,
        city = v_city,
        venue = v_venue,
        event_date = p_event_date,
        time_label = v_time_label,
        description = v_description,
        contact_limit = p_contact_limit,
        registration_open = coalesce(p_registration_open, true),
        updated_at = now()
    where e.id = p_id
    returning e.id into v_id;
    if v_id is null then
      raise exception 'event not found' using errcode = 'P0002';
    end if;
    perform public.admin_log('admin.event_update', null,
      jsonb_build_object('event_id', v_id, 'slug', v_slug));
  end if;

  return v_id;
end $$;
revoke execute on function public.admin_event_upsert(uuid, text, text, text, text, date, text, text, int, boolean) from public, anon;
grant execute on function public.admin_event_upsert(uuid, text, text, text, text, date, text, text, int, boolean) to authenticated, service_role;

create or replace function public.admin_event_applicants(p_event uuid)
returns table (
  id uuid, full_name text, email text, gender public.gender_type,
  city text, area text, status public.account_status,
  is_complete boolean, is_visible boolean, package_tier public.package_tier,
  request_count bigint, created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_event is null then
    raise exception 'event required' using errcode = '22023';
  end if;
  return query
    select
      p.id,
      p.full_name,
      coalesce(nullif(p.email, ''), u.email::text) as email,
      p.gender,
      p.city,
      p.area,
      p.status,
      p.is_complete,
      p.is_visible,
      p.package_tier,
      (
        select count(*)
        from public.contact_requests cr
        where cr.sender_id = p.id
          and cr.status::text not in ('admin_rejected', 'rejected')
      ) as request_count,
      p.created_at
    from public.profiles p
    left join auth.users u on u.id = p.id
    where p.event_id = p_event
    order by p.created_at desc;
end $$;
revoke execute on function public.admin_event_applicants(uuid) from public, anon;
grant execute on function public.admin_event_applicants(uuid) to authenticated, service_role;

create or replace function public.admin_event_move_to_main(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old uuid;
begin
  perform public.assert_admin();
  select p.event_id into v_old
  from public.profiles p where p.id = p_user
  for update;
  if not found then
    raise exception 'member not found' using errcode = 'P0002';
  end if;

  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles
  set event_id = null,
      updated_at = now()
  where id = p_user;
  perform set_config('zoujj.trusted', 'off', true);

  perform public.admin_log('admin.event_move_to_main', p_user,
    jsonb_build_object('from_event_id', v_old));
end $$;
revoke execute on function public.admin_event_move_to_main(uuid) from public, anon;
grant execute on function public.admin_event_move_to_main(uuid) to authenticated, service_role;

commit;
