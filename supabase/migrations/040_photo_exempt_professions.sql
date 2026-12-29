-- Zoujj · Photo-exempt professions (Armed Forces / Law Enforcement, Aviation Professional).
-- Fully idempotent. Keep profession strings in sync with PHOTO_EXEMPT_PROFESSIONS in src/lib/options.ts.
--
-- Rules:
-- 1. These professions never upload new photos (DB trigger + RLS + storage + API).
-- 2. Completeness does not require a photo for exempt professions.
-- 3. Existing photos are NOT auto-deleted; owner may delete; admins may still see them
--    in moderation / admin RPCs; other members never receive photo keys (directory,
--    member detail, requests) and cannot sign storage objects for those owners.
-- 4. Directory "with photo" filters: there is currently no member-facing with-photo
--    directory filter. If one is added later, photo-exempt complete members MUST remain
--    findable (do not require a visible photo for matching). Admin metrics `with_photo`
--    continue to count rows that physically have an approved photo.

-- ---------- 1. Single source of truth (SQL) ----------
create or replace function public.is_photo_exempt_profession(p_profession text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(coalesce(p_profession, '')) in (
    'Armed Forces / Law Enforcement',
    'Aviation Professional'
  );
$$;

-- SECURITY DEFINER: must read profiles.profession even when the caller cannot
-- see that row under RLS (e.g. member B evaluating photo policies for member A).
-- Without DEFINER, the select returns no row → coalesce(..., false) → false, and
-- connected members would incorrectly pass "not is_photo_exempt_profile" checks.
create or replace function public.is_photo_exempt_profile(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select public.is_photo_exempt_profession(p.profession) from public.profiles p where p.id = p_user_id),
    false
  );
$$;

-- Approved primary photo key visible to other members (null when exempt or absent).
-- Invoker on purpose: photo rows still respect RLS for direct RPC callers.
-- Exempt short-circuit uses is_photo_exempt_profile (DEFINER) so it cannot be bypassed.
create or replace function public.member_visible_primary_photo_url(p_owner uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when public.is_photo_exempt_profile(p_owner) then null
    else (
      select ph.url
      from public.profile_photos ph
      where ph.user_id = p_owner and ph.moderation = 'approved'
      order by ph.is_primary desc, ph.sort_order
      limit 1
    )
  end;
$$;

create or replace function public.member_visible_photo_urls(p_owner uuid)
returns text[]
language sql
stable
set search_path = ''
as $$
  select case
    when public.is_photo_exempt_profile(p_owner) then '{}'::text[]
    else coalesce(
      array(
        select ph.url
        from public.profile_photos ph
        where ph.user_id = p_owner and ph.moderation = 'approved'
        order by ph.is_primary desc, ph.sort_order
      ),
      '{}'::text[]
    )
  end;
$$;

revoke all on function public.is_photo_exempt_profession(text) from public, anon;
revoke all on function public.is_photo_exempt_profile(uuid) from public, anon;
revoke all on function public.member_visible_primary_photo_url(uuid) from public, anon;
revoke all on function public.member_visible_photo_urls(uuid) from public, anon;
grant execute on function public.is_photo_exempt_profession(text) to authenticated, service_role;
grant execute on function public.is_photo_exempt_profile(uuid) to authenticated, service_role;
grant execute on function public.member_visible_primary_photo_url(uuid) to authenticated, service_role;
grant execute on function public.member_visible_photo_urls(uuid) to authenticated, service_role;

-- ---------- 2. Completeness: photo not required when profession is exempt ----------
-- Same shape as 038; only the photo clause changes for regular members.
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
      and (
        public.is_photo_exempt_profession(p.profession)
        or exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.is_primary)
      ),
      false
    )
  end
$$;

-- Recompute is_complete for any profiles whose profession is already exempt
-- (idempotent; safe to re-run).
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles p
  set updated_at = now()
  where public.is_photo_exempt_profession(p.profession);
  perform set_config('zoujj.trusted', 'off', true);
end $$;

-- ---------- 3. Block new photo rows for exempt professions ----------
-- No admin / service_role JWT bypass: the platform must not collect photos for these
-- professions. zoujj.trusted remains for migrations/tests that seed legacy rows.
create or replace function public.guard_photo_exempt_profession()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;

  if current_setting('zoujj.trusted', true) = 'on' then
    return new;
  end if;

  if public.is_photo_exempt_profile(new.user_id) then
    raise exception 'PHOTO_EXEMPT: For the safety of our institutions and personnel, Zoujj does not collect photos for this profession. You may share pictures privately after both sides connect on WhatsApp.'
      using errcode = '42501';
  end if;

  return new;
end $$;

drop trigger if exists guard_photo_exempt_profession on public.profile_photos;
create trigger guard_photo_exempt_profession
  before insert or update of user_id on public.profile_photos
  for each row execute function public.guard_photo_exempt_profession();

-- ---------- 4. RLS: other members cannot read exempt owners' photo rows ----------
-- Owner + admin always; connected / shortlist viewers only when NOT photo-exempt.
drop policy if exists "photos: own/connected/admin read" on public.profile_photos;
create policy "photos: own/connected/admin read"
  on public.profile_photos for select to authenticated
  using (
    (
      auth.uid() = user_id
      or public.is_admin()
      or (
        public.is_connected(auth.uid(), user_id)
        and not public.is_photo_exempt_profile(user_id)
      )
    )
    and public.can_viewer_access_member(auth.uid(), user_id)
  );

-- Own insert: also refuse when the caller's profession is photo-exempt
drop policy if exists "photos: own insert" on public.profile_photos;
create policy "photos: own insert" on public.profile_photos
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_photo_exempt_profile(auth.uid())
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  );

-- Admin write: moderation / delete of leftover rows still allowed.
-- New inserts for exempt professions are blocked by guard_photo_exempt_profession
-- (no admin bypass) so admins cannot collect new photos for these members either.
drop policy if exists "photos: admin write" on public.profile_photos;
create policy "photos: admin write" on public.profile_photos
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Owner delete stays allowed (including when profession became exempt) so they can remove leftovers
drop policy if exists "photos: own delete" on public.profile_photos;
create policy "photos: own delete" on public.profile_photos
  for delete to authenticated
  using (
    auth.uid() = user_id
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  );

-- Own update (e.g. set primary) still allowed for non-locked owners, including exempt leftovers
drop policy if exists "photos: own update" on public.profile_photos;
create policy "photos: own update" on public.profile_photos
  for update to authenticated
  using (
    auth.uid() = user_id
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  )
  with check (auth.uid() = user_id);

-- ---------- 5. Storage: block upload + hide objects from other members ----------
drop policy if exists "photos bucket: own write" on storage.objects;
create policy "photos bucket: own write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('photos', 'photos-blur')
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_photo_exempt_profile(auth.uid())
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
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
        and not public.is_photo_exempt_profile(public.try_parse_uuid((storage.foldername(name))[1]))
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
        and not public.is_photo_exempt_profile(public.try_parse_uuid((storage.foldername(name))[1]))
      )
    )
  );

-- ---------- 6. Member-facing RPCs: never return photo keys for exempt professions ----------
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
    public.member_visible_primary_photo_url(o.id)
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
