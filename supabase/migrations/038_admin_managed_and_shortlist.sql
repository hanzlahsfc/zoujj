-- Zoujj · Milestone 09 (Part 2): Admin-managed profiles, profile locks,
-- presentation shortlist RLS/RPCs, member RPC name privacy + tier enforcement,
-- and admin management RPCs.
-- Fully idempotent: safe to re-run.

-- ---------- 1. Privileged column & lock guards ----------
create or replace function public.guard_profile_privileged()
returns trigger language plpgsql as $$
declare
  k text;
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
begin
  -- Admin-managed accounts must never have email OTP 2FA enabled (no emails to client)
  if coalesce(new.is_admin_managed, false) then
    new.email_2fa := false;
  end if;

  -- Trusted: service role, dashboard/migrations (postgres), or our own definer functions that opt in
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
    'package_tier', 'is_admin_managed', 'is_profile_locked'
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

  return new;
end $$;

-- Block photo mutations by locked / admin-managed clients (admins/service_role bypass)
create or replace function public.guard_locked_profile_photos()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_uid uuid := coalesce(new.user_id, old.user_id);
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role'
     or current_setting('zoujj.trusted', true) = 'on'
     or current_user in ('postgres', 'supabase_admin')
     or public.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if exists (
    select 1 from public.profiles p
    where p.id = target_uid and (p.is_profile_locked or p.is_admin_managed)
  ) then
    raise exception 'PROFILE_LOCKED: Photos for managed profiles are updated by the ZOUJJ team.'
      using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists guard_locked_profile_photos on public.profile_photos;
create trigger guard_locked_profile_photos
  before insert or update or delete on public.profile_photos
  for each row execute function public.guard_locked_profile_photos();

-- Prevent self-deletion of locked / admin-managed accounts
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  if exists (
    select 1 from public.profiles p
    where p.id = me and (p.is_profile_locked or p.is_admin_managed)
  ) then
    raise exception 'PROFILE_LOCKED: Managed accounts can only be removed by an administrator.'
      using errcode = '42501';
  end if;
  insert into public.events (user_id, event_type, target_id) values (null, 'account.self_delete', me);
  delete from auth.users where id = me;
end $$;

-- Profile completion: regular members unchanged (027 rule); admin-managed executive
-- profiles are complete with core demographic fields even without personal photos/numbers.
create or replace function public.profile_is_complete(p public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select case
    when coalesce(p.is_admin_managed, false) then coalesce(
      nullif(trim(p.full_name), '') is not null
      and p.date_of_birth is not null
      and p.gender is not null
      and nullif(trim(p.marital_status), '') is not null
      and nullif(trim(p.religion), '') is not null
      and nullif(trim(p.education), '') is not null
      and nullif(trim(p.profession), '') is not null
      and nullif(trim(p.country), '') is not null
      and nullif(trim(p.area), '') is not null,
      false
    )
    else coalesce(
      nullif(trim(p.full_name), '') is not null
      and p.date_of_birth is not null
      and p.gender is not null
      and nullif(trim(p.relationship), '') is not null
      and nullif(trim(p.marital_status), '') is not null
      and nullif(trim(p.religion), '') is not null
      and (p.religion <> 'Islam' or nullif(trim(p.sect), '') is not null)
      and nullif(trim(p.education), '') is not null
      and nullif(trim(p.profession), '') is not null
      and nullif(trim(p.country), '') is not null
      and nullif(trim(p.area), '') is not null
      and (p.created_at < timestamptz '2026-11-16 03:15:00+00' or nullif(trim(p.house), '') is not null)
      and (p.country <> 'Pakistan' or (nullif(trim(p.home_city), '') is not null and nullif(trim(p.city), '') is not null))
      and (p.country = 'Pakistan' or nullif(trim(p.current_city_abroad), '') is not null)
      and nullif(trim(p.mobile), '') is not null
      and nullif(trim(p.email), '') is not null
      and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
      false
    )
  end
$$;

-- ---------- 2. Presentation mode / Shortlist table + RLS ----------
create table if not exists public.managed_shortlists (
  managed_user_id uuid not null references public.profiles(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (managed_user_id, candidate_id),
  constraint managed_shortlists_no_self check (managed_user_id <> candidate_id)
);

create index if not exists managed_shortlists_managed_idx
  on public.managed_shortlists(managed_user_id, created_at desc);

alter table public.managed_shortlists enable row level security;

drop policy if exists "managed_shortlists: viewer or admin read" on public.managed_shortlists;
create policy "managed_shortlists: viewer or admin read"
  on public.managed_shortlists for select to authenticated
  using (auth.uid() = managed_user_id or public.is_admin());

revoke insert, update, delete on public.managed_shortlists from public, anon, authenticated;
grant select on public.managed_shortlists to authenticated, service_role;

create or replace function public.try_parse_uuid(p_text text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return p_text::uuid;
exception when others then
  return null;
end $$;

create or replace function public.is_viewer_admin_managed(p_viewer uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin_managed from public.profiles p where p.id = p_viewer), false)
$$;

create or replace function public.can_viewer_access_member(p_viewer uuid, p_candidate uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_viewer is not null and (
    p_viewer = p_candidate
    or public.is_admin()
    or not public.is_viewer_admin_managed(p_viewer)
    or exists (
      select 1 from public.managed_shortlists ms
      where ms.managed_user_id = p_viewer and ms.candidate_id = p_candidate
    )
  )
$$;

-- Tighten photo & storage policies so managed accounts cannot read/sign non-shortlisted photos
drop policy if exists "photos: own/connected/admin read" on public.profile_photos;
create policy "photos: own/connected/admin read"
  on public.profile_photos for select to authenticated
  using (
    (auth.uid() = user_id or public.is_connected(auth.uid(), user_id) or public.is_admin())
    and public.can_viewer_access_member(auth.uid(), user_id)
  );

drop policy if exists "photos bucket: own/connected/admin read" on storage.objects;
create policy "photos bucket: own/connected/admin read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or (
        public.try_parse_uuid((storage.foldername(name))[1]) is not null
        and public.is_connected(auth.uid(), public.try_parse_uuid((storage.foldername(name))[1]))
        and public.can_viewer_access_member(auth.uid(), public.try_parse_uuid((storage.foldername(name))[1]))
      )
    )
  );

drop policy if exists "photos-blur bucket: members read" on storage.objects;
create policy "photos-blur bucket: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos-blur' and (
      public.is_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
      or (
        public.try_parse_uuid((storage.foldername(name))[1]) is not null
        and public.can_viewer_access_member(auth.uid(), public.try_parse_uuid((storage.foldername(name))[1]))
      )
    )
  );

-- ---------- 3. Updated Member RPCs (Name Privacy + Shortlist + Tiers) ----------

-- 3a. Directory: masked names always for others; managed viewers ONLY see their shortlist
drop function if exists public.directory_page(text, int, int, gender_type, text, text, text, text, boolean, timestamptz, uuid, int);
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
begin
  perform public.require_complete_profile();
  v_is_managed := public.is_viewer_admin_managed(me);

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
    (select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.moderation = 'approved' order by ph.is_primary desc, ph.sort_order limit 1),
    p.photo_privacy,
    public.is_connected(me, p.id),
    p.created_at,
    p.package_tier
  from public.profiles p
  where p.id <> me
    and p.is_complete
    and p.status = 'active'
    and p.role = 'member'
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

-- 3b. Single member profile: full_name never sent to other members; shortlist + pending_admin enforced
drop function if exists public.member_profile(uuid);
create or replace function public.member_profile(p_id uuid)
returns table(
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender public.gender_type,
  religion text, sect text, marital_status text, height_cm smallint,
  education text, profession text, comments text, bio text,
  photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status public.request_status, request_outgoing boolean,
  package_tier public.package_tier
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_is_managed boolean;
  v_shortlisted boolean := false;
  ok boolean;
  wa_ok boolean;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;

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
    case when p.id = me then p.full_name else public.masked_name(p.full_name) end,
    case when p.id = me then p.full_name else null end,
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
    array(select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.moderation = 'approved' order by ph.is_primary desc, ph.sort_order),
    p.photo_privacy,
    ok,
    r.id,
    r.status,
    r.sender_id = me,
    p.package_tier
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
    and (p.is_visible or ok or p.id = me or (v_shortlisted and p.is_admin_managed))
    and (p.status = 'active' or p.id = me);
end $$;
revoke execute on function public.member_profile(uuid) from public, anon;
grant execute on function public.member_profile(uuid) to authenticated, service_role;

-- 3c. My contact requests: masked names always; hide pending_admin & admin_rejected from recipient; respect shortlist
create or replace function public.my_contact_requests()
returns table(
  id uuid, other_id uuid, display_name text, outgoing boolean,
  status public.request_status, created_at timestamptz, photo_key text
) language sql stable security definer set search_path = '' as $$
  select
    r.id,
    o.id,
    public.masked_name(o.full_name),
    r.sender_id = auth.uid(),
    r.status,
    r.created_at,
    (select ph.url from public.profile_photos ph where ph.user_id = o.id and ph.moderation = 'approved' order by ph.is_primary desc, ph.sort_order limit 1)
  from public.contact_requests r
  join public.profiles o on o.id = case when r.sender_id = auth.uid() then r.recipient_id else r.sender_id end
  where (
      r.sender_id = auth.uid()
      or (r.recipient_id = auth.uid() and r.status::text not in ('pending_admin', 'admin_rejected'))
    )
    and not public.is_blocked(r.sender_id, r.recipient_id)
    and public.can_viewer_access_member(auth.uid(), o.id)
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.status = 'active' and me.is_complete)
  order by r.created_at desc
$$;

-- 3d. Send contact request: shortlist + tier restriction + upgrade code + big-package block + pending_admin queue
create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_p record;
  rec_p record;
  v_status public.request_status;
  rid uuid;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_request', 10, 2);

  if p_recipient = me then
    raise exception 'cannot request yourself';
  end if;

  select p.id, p.package_tier, p.is_admin_managed into me_p
  from public.profiles p where p.id = me;

  if me_p.is_admin_managed and not exists (
    select 1 from public.managed_shortlists ms
    where ms.managed_user_id = me and ms.candidate_id = p_recipient
  ) then
    raise exception 'not available';
  end if;

  select p.id, p.package_tier, p.is_admin_managed, p.is_complete, p.is_visible, p.status, p.role into rec_p
  from public.profiles p where p.id = p_recipient;

  if rec_p.id is null
     or public.is_blocked(me, p_recipient)
     or not rec_p.is_complete
     or rec_p.status <> 'active'
     or rec_p.role <> 'member'
     or (not rec_p.is_visible and not (me_p.is_admin_managed and rec_p.is_admin_managed))
  then
    raise exception 'not available';
  end if;

  -- Rule 4: Free / smaller-package member requesting a bigger-package member -> specific upgrade error code
  if public.package_tier_rank(me_p.package_tier) < public.package_tier_rank(rec_p.package_tier) then
    raise exception 'TIER_UPGRADE_REQUIRED:%', rec_p.package_tier
      using errcode = 'P0001', hint = 'upgrade_package';
  end if;

  -- Rule 3: Strictly same package tier only
  if me_p.package_tier <> rec_p.package_tier then
    raise exception 'TIER_MISMATCH:%:%', me_p.package_tier, rec_p.package_tier
      using errcode = 'P0001', hint = 'same_tier_only';
  end if;

  -- Rule 5(a) & 6: Big-package (25k/50k/100k) and admin-managed members do not self-send random requests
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

  v_status := case
    when public.is_big_package_tier(rec_p.package_tier) then 'pending_admin'::public.request_status
    else 'pending'::public.request_status
  end;

  insert into public.contact_requests (sender_id, recipient_id, status)
  values (me, p_recipient, v_status)
  returning id into rid;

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

-- 3e. Respond contact request: emit admin dashboard alert when a managed account is involved
create or replace function public.respond_contact_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
begin
  perform public.require_complete_profile();
  update public.contact_requests
    set status = case when p_accept then 'accepted'::public.request_status else 'rejected'::public.request_status end,
        responded_at = now()
    where id = p_request and recipient_id = me and status = 'pending'
    returning * into r;
  if not found then raise exception 'request not found'; end if;

  insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.' || case when p_accept then 'accepted' else 'rejected' end, p_request, null);

  if exists (
    select 1 from public.profiles p
    where p.id in (r.sender_id, r.recipient_id) and p.is_admin_managed
  ) then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me,
      'managed_account.request_alert',
      r.sender_id,
      jsonb_build_object('request_id', p_request, 'accepted', p_accept, 'event', 'request_responded')
    );
  end if;
end $$;
revoke execute on function public.respond_contact_request(uuid, boolean) from public, anon;
grant execute on function public.respond_contact_request(uuid, boolean) to authenticated, service_role;

-- 3f. Matchmaking Q&A state: always mask other_name + never expose managed client's mobile directly
create or replace function public.get_connection_matchmaking(p_connection_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  other_user uuid;
  me_p record;
  other_p record;
  my_qs jsonb;
  their_qs jsonb;
  their_total int;
  their_answered int;
  my_done boolean;
  their_done boolean;
  my_c public.connection_decision_choice;
  their_c public.connection_decision_choice;
  mutual_wa boolean;
begin
  perform public.require_complete_profile();

  select cr.* into r
  from public.contact_requests cr
  where cr.id = p_connection_id
    and (cr.sender_id = me or cr.recipient_id = me);

  if not found then
    raise exception 'connection not found' using errcode = '42501';
  end if;

  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  other_user := case when r.sender_id = me then r.recipient_id else r.sender_id end;
  if not public.can_viewer_access_member(me, other_user) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  select p.id, p.full_name, p.gender, p.mobile, p.is_admin_managed into me_p from public.profiles p where p.id = me;
  select p.id, p.full_name, p.gender, p.mobile, p.is_admin_managed into other_p from public.profiles p where p.id = other_user;

  if r.status::text = 'closed' then
    return jsonb_build_object(
      'connection_id', r.id,
      'status', 'closed',
      'viewer_is_sender', (r.sender_id = me),
      'other_id', other_user,
      'other_name', public.masked_name(other_p.full_name),
      'my_gender', me_p.gender,
      'other_gender', other_p.gender,
      'my_questions', '[]'::jsonb,
      'their_questions', '[]'::jsonb,
      'their_total_questions', 0,
      'their_answered_count', 0,
      'my_answered_all', false,
      'their_answered_all', false,
      'both_answered', false,
      'my_choice', null,
      'their_choice', null,
      'mutual_whatsapp', false,
      'other_whatsapp', null,
      'my_whatsapp', null
    );
  end if;

  if r.status <> 'accepted' then
    raise exception 'connection not accepted' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_en', q.question_en,
        'question_ur', q.question_ur,
        'options', q.options,
        'sort', q.sort,
        'answer_index', a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into my_qs
  from public.qa_questions q
  left join public.qa_answers a on a.question_id = q.id and a.user_id = me
  where q.active and q.target_gender = me_p.gender;

  select count(*)::int into their_total
  from public.qa_questions q
  where q.active and q.target_gender = other_p.gender;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_en', q.question_en,
        'question_ur', q.question_ur,
        'options', q.options,
        'sort', q.sort,
        'answer_index', a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into their_qs
  from public.qa_questions q
  join public.qa_answers a on a.question_id = q.id and a.user_id = other_user
  where q.active
    and q.target_gender = other_p.gender
    and a.answer_index >= 0
    and a.answer_index < jsonb_array_length(q.options);

  their_answered := jsonb_array_length(their_qs);
  my_done := public.member_has_answered_all_qa(me);
  their_done := public.member_has_answered_all_qa(other_user);

  select cd.choice into my_c
  from public.connection_decisions cd
  where cd.connection_id = p_connection_id and cd.user_id = me;

  select cd.choice into their_c
  from public.connection_decisions cd
  where cd.connection_id = p_connection_id and cd.user_id = other_user;

  mutual_wa := (my_c = 'exchange_whatsapp' and their_c = 'exchange_whatsapp');

  return jsonb_build_object(
    'connection_id', r.id,
    'status', r.status::text,
    'viewer_is_sender', (r.sender_id = me),
    'other_id', other_user,
    'other_name', public.masked_name(other_p.full_name),
    'my_gender', me_p.gender,
    'other_gender', other_p.gender,
    'my_questions', my_qs,
    'their_questions', their_qs,
    'their_total_questions', their_total,
    'their_answered_count', their_answered,
    'my_answered_all', my_done,
    'their_answered_all', their_done,
    'both_answered', (my_done and their_done),
    'my_choice', my_c,
    'their_choice', case when mutual_wa then 'exchange_whatsapp' else null end,
    'mutual_whatsapp', mutual_wa,
    'other_whatsapp', case when mutual_wa and not other_p.is_admin_managed then other_p.mobile else null end,
    'my_whatsapp', case when mutual_wa and not me_p.is_admin_managed then me_p.mobile else null end
  );
end $$;
revoke execute on function public.get_connection_matchmaking(uuid) from public, anon;
grant execute on function public.get_connection_matchmaking(uuid) to authenticated, service_role;

-- 3g. Pre-decision sender answers: masked sender_name for recipient; block pending_admin/admin_rejected for recipient
create or replace function public.get_request_answers(p_connection_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  sp record;
  answers jsonb;
begin
  perform public.require_complete_profile();

  select cr.* into r from public.contact_requests cr
  where cr.id = p_connection_id
    and (
      cr.sender_id = me
      or (cr.recipient_id = me and cr.status::text not in ('pending_admin', 'admin_rejected'))
    );
  if not found then
    raise exception 'request not found' using errcode = '42501';
  end if;
  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  select p.full_name, p.gender into sp from public.profiles p where p.id = r.sender_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_ur', q.question_ur,
        'question_en', q.question_en,
        'sort', q.sort,
        'answer', q.options->>a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into answers
  from public.qa_questions q
  join public.qa_answers a on a.question_id = q.id and a.user_id = r.sender_id
  where q.active
    and q.target_gender = sp.gender
    and a.answer_index >= 0
    and a.answer_index < jsonb_array_length(q.options);

  return jsonb_build_object(
    'request_id', r.id,
    'status', r.status::text,
    'viewer_is_sender', (r.sender_id = me),
    'sender_name', case when r.sender_id = me then sp.full_name else public.masked_name(sp.full_name) end,
    'answers', answers
  );
end $$;
revoke execute on function public.get_request_answers(uuid) from public, anon;
grant execute on function public.get_request_answers(uuid) to authenticated, service_role;

-- 3h. Managed account login & auth-email suppression alerts (admin dashboard only)
create or replace function public.record_managed_login_alert()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return; end if;
  if exists (select 1 from public.profiles p where p.id = me and p.is_admin_managed) then
    insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'managed_account.login', me, jsonb_build_object('source', 'password_login'));
  end if;
end $$;
revoke execute on function public.record_managed_login_alert() from public, anon;
grant execute on function public.record_managed_login_alert() to authenticated, service_role;

-- Suppresses outbound auth emails (resetPasswordForEmail / signUp) for admin-managed client emails
-- and routes the alert to the admin dashboard instead. Callable by server actions.
create or replace function public.suppress_managed_auth_email(p_email text, p_action text default 'password_reset')
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_norm text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
begin
  if v_norm = '' then return false; end if;

  select p.id into v_uid
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.is_admin_managed
    and (lower(coalesce(u.email, '')) = v_norm or lower(coalesce(p.email, '')) = v_norm)
  limit 1;

  if v_uid is null then
    return false;
  end if;

  insert into public.events (user_id, event_type, target_id, meta)
  values (
    null,
    'managed_account.email_suppressed',
    v_uid,
    jsonb_build_object('action', left(coalesce(p_action, 'auth'), 40))
  );
  return true;
end $$;
revoke execute on function public.suppress_managed_auth_email(text, text) from public;
grant execute on function public.suppress_managed_auth_email(text, text) to anon, authenticated, service_role;

-- ---------- 4. Admin RPCs (Tier/Flag Assignment, Request Queue/Sending, Shortlist, Metrics) ----------

create or replace function public.admin_set_member_tier_and_flags(
  p_user_id uuid,
  p_package_tier public.package_tier,
  p_is_admin_managed boolean,
  p_is_profile_locked boolean,
  p_is_visible boolean default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set
    package_tier = coalesce(p_package_tier, package_tier),
    is_admin_managed = coalesce(p_is_admin_managed, is_admin_managed),
    is_profile_locked = coalesce(p_is_profile_locked, is_profile_locked),
    is_visible = coalesce(p_is_visible, is_visible),
    is_vip = (coalesce(p_package_tier, package_tier) = 'royal_100k'::public.package_tier),
    email_2fa = case when coalesce(p_is_admin_managed, is_admin_managed) then false else email_2fa end
  where id = p_user_id;
  perform set_config('zoujj.trusted', 'off', true);

  perform public.admin_log(
    'admin.set_tier_flags',
    p_user_id,
    jsonb_build_object(
      'package_tier', p_package_tier,
      'is_admin_managed', p_is_admin_managed,
      'is_profile_locked', p_is_profile_locked,
      'is_visible', p_is_visible
    )
  );
end $$;
revoke execute on function public.admin_set_member_tier_and_flags(uuid, public.package_tier, boolean, boolean, boolean) from public, anon;
grant execute on function public.admin_set_member_tier_and_flags(uuid, public.package_tier, boolean, boolean, boolean) to authenticated, service_role;

-- Admin sends a request on behalf of a big-package (25k/50k/100k) or admin-managed member to a SAME-TIER member
create or replace function public.admin_create_contact_request(
  p_sender uuid,
  p_recipient uuid,
  p_deliver_now boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sp record;
  rp record;
  v_status public.request_status;
  rid uuid;
begin
  perform public.assert_admin();
  if p_sender is null or p_recipient is null or p_sender = p_recipient then
    raise exception 'Sender and recipient must be two different members.' using errcode = '22023';
  end if;

  select p.id, p.full_name, p.package_tier, p.is_admin_managed, p.is_complete, p.status, p.role
  into sp from public.profiles p where p.id = p_sender;

  select p.id, p.full_name, p.package_tier, p.is_admin_managed, p.is_complete, p.status, p.role
  into rp from public.profiles p where p.id = p_recipient;

  if sp.id is null or rp.id is null or sp.role <> 'member' or rp.role <> 'member' then
    raise exception 'Both accounts must be valid members.' using errcode = '22023';
  end if;
  if sp.status <> 'active' or rp.status <> 'active' or not sp.is_complete or not rp.is_complete then
    raise exception 'Both members must have active, complete profiles.' using errcode = '22023';
  end if;
  if public.is_blocked(p_sender, p_recipient) then
    raise exception 'Cannot create a request between blocked members.' using errcode = '22023';
  end if;
  if not (public.is_big_package_tier(sp.package_tier) or sp.is_admin_managed) then
    raise exception 'Admin-initiated requests are for big-package (25k/50k/100k) or admin-managed members.' using errcode = '22023';
  end if;
  if sp.package_tier <> rp.package_tier then
    raise exception 'Cross-tier requests are not allowed (% -> %): both members must be on the same package tier.',
      sp.package_tier, rp.package_tier using errcode = '22023';
  end if;
  if exists (
    select 1 from public.contact_requests
    where (sender_id = p_sender and recipient_id = p_recipient)
       or (sender_id = p_recipient and recipient_id = p_sender)
  ) then
    raise exception 'A request already exists between these two members.' using errcode = '22023';
  end if;

  if public.is_big_package_tier(rp.package_tier) and not coalesce(p_deliver_now, false) then
    v_status := 'pending_admin'::public.request_status;
  else
    v_status := 'pending'::public.request_status;
    perform set_config('zoujj.admin_direct_deliver', 'on', true);
  end if;

  insert into public.contact_requests (sender_id, recipient_id, status)
  values (p_sender, p_recipient, v_status)
  returning id into rid;

  perform set_config('zoujj.admin_direct_deliver', 'off', true);

  perform public.admin_log(
    'admin.create_request',
    p_sender,
    jsonb_build_object('request_id', rid, 'recipient_id', p_recipient, 'tier', sp.package_tier, 'status', v_status)
  );

  if sp.is_admin_managed or rp.is_admin_managed then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      auth.uid(),
      'managed_account.request_alert',
      case when rp.is_admin_managed then p_recipient else p_sender end,
      jsonb_build_object('request_id', rid, 'sender_id', p_sender, 'recipient_id', p_recipient, 'status', v_status)
    );
  end if;

  return rid;
end $$;
revoke execute on function public.admin_create_contact_request(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_create_contact_request(uuid, uuid, boolean) to authenticated, service_role;

-- Admin approves or rejects a pending_admin request
create or replace function public.admin_review_contact_request(
  p_request_id uuid,
  p_approve boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  perform public.assert_admin();
  select * into r from public.contact_requests where id = p_request_id for update;
  if not found then
    raise exception 'Request not found.' using errcode = 'P0002';
  end if;
  if r.status::text <> 'pending_admin' then
    raise exception 'Only requests awaiting admin approval can be reviewed.' using errcode = '22023';
  end if;

  update public.contact_requests set
    status = case
      when p_approve then 'pending'::public.request_status
      else 'admin_rejected'::public.request_status
    end,
    responded_at = case when p_approve then null else now() end
  where id = p_request_id;

  perform public.admin_log(
    'admin.request_' || case when p_approve then 'approve' else 'reject' end,
    r.recipient_id,
    jsonb_build_object('request_id', p_request_id, 'sender_id', r.sender_id)
  );

  if p_approve and exists (select 1 from public.profiles p where p.id = r.recipient_id and p.is_admin_managed) then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      auth.uid(),
      'managed_account.request_alert',
      r.recipient_id,
      jsonb_build_object('request_id', p_request_id, 'sender_id', r.sender_id, 'event', 'admin_approved_delivery')
    );
  end if;
end $$;
revoke execute on function public.admin_review_contact_request(uuid, boolean) from public, anon;
grant execute on function public.admin_review_contact_request(uuid, boolean) to authenticated, service_role;

-- Updated admin_list_requests with tier + managed metadata
drop function if exists public.admin_list_requests(uuid, public.request_status);
create or replace function public.admin_list_requests(
  p_user uuid default null,
  p_status public.request_status default null
) returns table(
  id uuid,
  sender_id uuid,
  sender_name text,
  sender_tier public.package_tier,
  sender_managed boolean,
  recipient_id uuid,
  recipient_name text,
  recipient_tier public.package_tier,
  recipient_managed boolean,
  status public.request_status,
  created_at timestamptz,
  responded_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select
      cr.id,
      cr.sender_id, sp.full_name, sp.package_tier, sp.is_admin_managed,
      cr.recipient_id, rp.full_name, rp.package_tier, rp.is_admin_managed,
      cr.status, cr.created_at, cr.responded_at
    from public.contact_requests cr
    join public.profiles sp on sp.id = cr.sender_id
    join public.profiles rp on rp.id = cr.recipient_id
    where (p_user is null or cr.sender_id = p_user or cr.recipient_id = p_user)
      and (p_status is null or cr.status = p_status)
    order by
      case when cr.status::text = 'pending_admin' then 0 else 1 end,
      cr.created_at desc
    limit 500;
end $$;
revoke execute on function public.admin_list_requests(uuid, public.request_status) from public, anon;
grant execute on function public.admin_list_requests(uuid, public.request_status) to authenticated, service_role;

-- Shortlist management RPCs
create or replace function public.admin_add_shortlist(
  p_managed_user uuid,
  p_candidate uuid,
  p_note text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_managed_user is null or p_candidate is null or p_managed_user = p_candidate then
    raise exception 'Select two distinct members.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_managed_user and is_admin_managed) then
    raise exception 'Target account must be marked as Admin-Managed first.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_candidate and role = 'member') then
    raise exception 'Candidate member not found.' using errcode = '22023';
  end if;

  insert into public.managed_shortlists (managed_user_id, candidate_id, note, created_by)
  values (p_managed_user, p_candidate, nullif(left(btrim(coalesce(p_note, '')), 200), ''), auth.uid())
  on conflict (managed_user_id, candidate_id)
  do update set note = excluded.note, created_by = auth.uid();

  perform public.admin_log(
    'admin.shortlist_add',
    p_managed_user,
    jsonb_build_object('candidate_id', p_candidate)
  );
end $$;
revoke execute on function public.admin_add_shortlist(uuid, uuid, text) from public, anon;
grant execute on function public.admin_add_shortlist(uuid, uuid, text) to authenticated, service_role;

create or replace function public.admin_remove_shortlist(
  p_managed_user uuid,
  p_candidate uuid
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  delete from public.managed_shortlists
  where managed_user_id = p_managed_user and candidate_id = p_candidate;

  perform public.admin_log(
    'admin.shortlist_remove',
    p_managed_user,
    jsonb_build_object('candidate_id', p_candidate)
  );
end $$;
revoke execute on function public.admin_remove_shortlist(uuid, uuid) from public, anon;
grant execute on function public.admin_remove_shortlist(uuid, uuid) to authenticated, service_role;

create or replace function public.admin_list_shortlist(p_managed_user uuid)
returns table(
  candidate_id uuid,
  full_name text,
  gender public.gender_type,
  city text,
  package_tier public.package_tier,
  is_complete boolean,
  note text,
  created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select
      p.id, p.full_name, p.gender, p.city, p.package_tier, p.is_complete,
      ms.note, ms.created_at
    from public.managed_shortlists ms
    join public.profiles p on p.id = ms.candidate_id
    where ms.managed_user_id = p_managed_user
    order by ms.created_at desc;
end $$;
revoke execute on function public.admin_list_shortlist(uuid) from public, anon;
grant execute on function public.admin_list_shortlist(uuid) to authenticated, service_role;

-- Candidate picker helper for Admin UI (shortlisting & same-tier request creation)
create or replace function public.admin_candidate_pool(
  p_for_user uuid,
  p_same_tier_only boolean default false,
  p_limit int default 100
) returns table(
  id uuid,
  full_name text,
  email text,
  gender public.gender_type,
  city text,
  package_tier public.package_tier,
  is_admin_managed boolean
) language plpgsql stable security definer set search_path = '' as $$
declare
  u record;
begin
  perform public.assert_admin();
  select p.id, p.gender, p.package_tier into u from public.profiles p where p.id = p_for_user;
  if u.id is null then return; end if;

  return query
    select
      p.id, p.full_name, au.email::text, p.gender, p.city, p.package_tier, p.is_admin_managed
    from public.profiles p
    join auth.users au on au.id = p.id
    where p.id <> p_for_user
      and p.role = 'member'
      and p.status = 'active'
      and p.is_complete
      and not public.is_blocked(p_for_user, p.id)
      and (not p_same_tier_only or p.package_tier = u.package_tier)
    order by
      case when u.gender is not null and p.gender <> u.gender then 0 else 1 end,
      p.created_at desc
    limit least(greatest(coalesce(p_limit, 100), 1), 300);
end $$;
revoke execute on function public.admin_candidate_pool(uuid, boolean, int) from public, anon;
grant execute on function public.admin_candidate_pool(uuid, boolean, int) to authenticated, service_role;

-- Updated admin_users with tier + managed/locked columns and filters
drop function if exists public.admin_users(text, text, int, int);
create or replace function public.admin_users(
  p_search text default null,
  p_status text default null,
  p_limit int default 25,
  p_offset int default 0
) returns table(
  id uuid, email text, full_name text, city text, gender public.gender_type,
  role public.user_role, status public.account_status, is_complete boolean,
  photos int, created_at timestamptz, total bigint,
  package_tier public.package_tier, is_admin_managed boolean, is_profile_locked boolean
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select
    p.id, u.email::text, p.full_name, p.city, p.gender, p.role, p.status, p.is_complete,
    (select count(*)::int from public.profile_photos ph where ph.user_id = p.id),
    p.created_at,
    count(*) over (),
    p.package_tier, p.is_admin_managed, p.is_profile_locked
  from public.profiles p
  join auth.users u on u.id = p.id
  where (
      p_search is null or p_search = ''
      or u.email ilike '%' || p_search || '%'
      or p.full_name ilike '%' || p_search || '%'
      or p.mobile ilike '%' || p_search || '%'
      or p.id::text = p_search
    )
    and (
      p_status is null or p_status = ''
      or (p_status = 'suspended' and p.status = 'suspended')
      or (p_status = 'incomplete' and not p.is_complete)
      or (p_status = 'complete' and p.is_complete)
      or (p_status = 'admin' and p.role = 'admin')
      or (p_status = 'managed' and p.is_admin_managed)
      or (p_status = 'big_package' and public.is_big_package_tier(p.package_tier))
    )
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;
revoke execute on function public.admin_users(text, text, int, int) from public, anon;
grant execute on function public.admin_users(text, text, int, int) to authenticated, service_role;

-- Updated admin_metrics with pending_admin queue count + managed client alerts
create or replace function public.admin_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'members', (select count(*) from public.profiles),
    'complete', (select count(*) from public.profiles where is_complete),
    'incomplete', (select count(*) from public.profiles where not is_complete),
    'suspended', (select count(*) from public.profiles where status = 'suspended'),
    'managed_members', (select count(*) from public.profiles where is_admin_managed),
    'big_package_members', (select count(*) from public.profiles where public.is_big_package_tier(package_tier)),
    'male', (select count(*) from public.profiles where gender = 'male'),
    'female', (select count(*) from public.profiles where gender = 'female'),
    'signups_today', (select count(*) from public.profiles where created_at >= date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'),
    'signups_7d', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'signups_30d', (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    'photos_pending', (select count(*) from public.profile_photos where moderation = 'pending'),
    'requests_total', (select count(*) from public.contact_requests),
    'requests_accepted', (select count(*) from public.contact_requests where status = 'accepted'),
    'requests_pending', (select count(*) from public.contact_requests where status = 'pending'),
    'requests_pending_admin', (select count(*) from public.contact_requests where status::text = 'pending_admin'),
    'blocks', (select count(*) from public.blocks),
    'with_photo', (select count(*) from public.profiles p where p.is_complete
                    and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.moderation = 'approved')),
    'with_request', (select count(*) from public.profiles p where p.is_complete
                    and exists (select 1 from public.contact_requests r where p.id in (r.sender_id, r.recipient_id))),
    'signups_by_day', (select jsonb_agg(jsonb_build_object('day', d, 'n', coalesce(c.n, 0)) order by d)
        from generate_series((now() at time zone 'Asia/Karachi')::date - 13, (now() at time zone 'Asia/Karachi')::date, interval '1 day') g(d)
        left join (select (created_at at time zone 'Asia/Karachi')::date dt, count(*) n from public.profiles
                   where created_at >= now() - interval '15 days' group by 1) c on c.dt = g.d::date),
    'recent_signups', (select coalesce(jsonb_agg(s order by s.created_at desc), '[]'::jsonb) from (
        select p.id, p.full_name, p.city, p.is_complete, p.status, p.created_at, u.email,
               p.package_tier, p.is_admin_managed,
               (select ph.url from public.profile_photos ph where ph.user_id = p.id order by ph.is_primary desc, ph.sort_order limit 1) photo
        from public.profiles p join auth.users u on u.id = p.id
        order by p.created_at desc limit 8) s),
    'recent_admin', (select coalesce(jsonb_agg(a order by a.id desc), '[]'::jsonb) from (
        select e.id, e.event_type, e.target_id, e.created_at,
               coalesce(ap.full_name, au.email) actor, tp.full_name target
        from public.events e
        left join public.profiles ap on ap.id = e.user_id
        left join auth.users au on au.id = e.user_id
        left join public.profiles tp on tp.id = e.target_id
        where e.event_type like 'admin.%' and e.event_type <> 'admin.view_user'
        order by e.id desc limit 8) a),
    'managed_alerts', (select coalesce(jsonb_agg(ma order by ma.id desc), '[]'::jsonb) from (
        select e.id, e.event_type, e.user_id, e.target_id, e.meta, e.created_at,
               coalesce(ap.full_name, au.email) actor,
               coalesce(tp.full_name, tu.email) target
        from public.events e
        left join public.profiles ap on ap.id = e.user_id
        left join auth.users au on au.id = e.user_id
        left join public.profiles tp on tp.id = e.target_id
        left join auth.users tu on tu.id = e.target_id
        where e.event_type like 'managed_account.%' or e.event_type = 'contact_request.pending_admin'
        order by e.id desc limit 12) ma)
  );
end $$;
