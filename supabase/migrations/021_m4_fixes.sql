-- Zoujj · M4 audit fixes.
-- 1. Photos are genuinely held for review: members see approved photos only
--    (was: pending photos displayed everywhere; 'rejected' was dead state).
--    Members keep seeing their OWN pending photos in the profile editor.
-- 2. INSERT-side moderation guard: members can't save a photo pre-approved.
-- 3. Suspended members are gated at the DB level in the request flows too,
--    not just via require_complete_profile inside other RPCs.
-- 4. blocks table becomes read-only for members — insert/delete go through
--    the rate-limited, audited block_member/unblock_member RPCs.

-- ---------- 1a. photo moderation guard: force 'pending' on untrusted inserts ----------
create or replace function public.guard_photo_moderation()
returns trigger language plpgsql as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role'
     or current_user in ('postgres', 'supabase_admin')
     or current_setting('zoujj.trusted', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.moderation := 'pending';
    return new;
  end if;
  if new.moderation is distinct from old.moderation then
    raise exception 'cannot modify moderation';
  end if;
  return new;
end $$;
drop trigger if exists guard_photo_moderation on public.profile_photos;
create trigger guard_photo_moderation before insert or update on public.profile_photos
  for each row execute function public.guard_photo_moderation();

-- ---------- 1b. directory_page: approved photos only ----------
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
         (select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.is_primary and ph.moderation = 'approved'),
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

-- ---------- 1c. member_profile: approved photos only ----------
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
         array(select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.moderation = 'approved' order by ph.is_primary desc, ph.sort_order),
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

-- ---------- 1d. my_contact_requests: approved photos + suspended members gated ----------
create or replace function public.my_contact_requests()
returns table (id uuid, other_id uuid, display_name text, outgoing boolean, status request_status, created_at timestamptz, photo_key text)
language sql stable security definer set search_path = '' as $$
  select r.id, o.id, public.first_name(o.full_name), r.sender_id = auth.uid(), r.status, r.created_at,
         (select ph.url from public.profile_photos ph where ph.user_id = o.id and ph.is_primary and ph.moderation = 'approved')
  from public.contact_requests r
  join public.profiles o on o.id = case when r.sender_id = auth.uid() then r.recipient_id else r.sender_id end
  where auth.uid() in (r.sender_id, r.recipient_id) and not public.is_blocked(r.sender_id, r.recipient_id)
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.status = 'active' and me.is_complete)
  order by r.created_at desc
$$;

-- ---------- 3. respond + reopen: suspended/incomplete callers rejected ----------
create or replace function public.respond_contact_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform public.require_complete_profile();
  update public.contact_requests
    set status = case when p_accept then 'accepted'::public.request_status else 'rejected'::public.request_status end,
        responded_at = now()
    where id = p_request and recipient_id = me and status = 'pending';
  if not found then raise exception 'request not found'; end if;
  insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.' || case when p_accept then 'accepted' else 'rejected' end, p_request, null);
end $$;

create or replace function public.reopen_contact_request(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform public.require_complete_profile();
  update public.contact_requests
     set status = 'pending'::public.request_status, responded_at = null
   where id = p_request and recipient_id = me and status = 'rejected';
  if not found then raise exception 'request not found'; end if;
  insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.reopened', p_request, null);
end $$;

-- ---------- 4. blocks: members can only READ; mutations via RPCs ----------
drop policy if exists "blocks: own" on public.blocks;
create policy "blocks: own read" on public.blocks for select using (auth.uid() = blocker_id);
