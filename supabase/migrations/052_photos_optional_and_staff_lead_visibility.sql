-- Zoujj: photos optional for everyone, photos gated by admin approval, and
-- staff-created (website / managed) leads stop getting stuck as "Not Visible".
--
-- Why this exists
--   050 made the directory rule photo-free for regular members, but the rule
--   still asked a staff-created lead for relationship, sect, education,
--   profession, house, mobile and email. Leads captured from the popup form or
--   the admin intake rarely carry all of those, so real people (e.g. the
--   FazilatAbid profile) sat at is_complete = false and were invisible in the
--   directory even though the team had already approved them.
--
-- What changes
--   1. Self-registered members: unchanged strict rule, still photo-free.
--   2. Staff-created profiles (is_admin_managed, or a website submission whose
--      login email is the internal managed-...@managed.* placeholder): require
--      only the things a directory card cannot render without - full name,
--      date of birth, gender and an area or city. Everything else is optional
--      and the UI simply omits it.
--   3. Photos stay optional and still require admin approval before they are
--      visible: moderation defaults to 'pending', the 021 guard forces
--      'pending' on every member insert, and every public function only reads
--      photos where moderation = 'approved'. Nothing about that approval gate
--      changes here; this migration only pins the default so the policy is
--      stated in one place.
--   4. Every profile is recomputed once so the fix applies immediately.
--   5. admin_profile_missing_fields() lets the admin screen report exactly
--      which fields are still missing instead of a generic "incomplete".
--
-- Safe to re-run.

begin;

-- ---------- 1. completeness rule ----------

create or replace function public.profile_is_staff_created(p public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p.is_admin_managed, false)
      or coalesce(p.email like 'managed-%@managed.%', false)
$$;

create or replace function public.profile_is_complete(p public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select case
    -- staff-created lead: only what a profile card needs
    when public.profile_is_staff_created(p) then coalesce(
      nullif(trim(p.full_name), '') is not null
      and p.date_of_birth is not null
      and p.gender is not null
      and (nullif(trim(p.area), '') is not null or nullif(trim(p.city), '') is not null),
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
      and nullif(trim(p.email), '') is not null,
      false
    )
  end
$$;

-- ---------- 2. photo policy (optional + admin approval only) ----------

alter table public.profile_photos
  alter column moderation set default 'pending';

-- The enforcement itself is already in place and is deliberately not touched
-- here: the 021 guard_photo_moderation trigger forces 'pending' on every
-- untrusted insert and blocks any non-service/admin change to moderation, and
-- every public function reads photos only where moderation = 'approved'
-- (member_visible_photo_urls, directory_page, member_profile). Photos therefore
-- stay optional, and a newly uploaded photo can never show before an admin
-- approves it.

-- ---------- 3. recompute every profile ----------

update public.profiles p
set updated_at = now()
where p.is_complete is distinct from public.profile_is_complete(p);

-- ---------- 4. admin diagnostics ----------

create or replace function public.admin_profile_missing_fields(p_id uuid)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  out_fields text[] := '{}';
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  select * into p from public.profiles where id = p_id;
  if p.id is null then return null; end if;

  if public.profile_is_staff_created(p) then
    if nullif(trim(p.full_name), '') is null then out_fields := out_fields || 'full_name'; end if;
    if p.date_of_birth is null then out_fields := out_fields || 'date_of_birth'; end if;
    if p.gender is null then out_fields := out_fields || 'gender'; end if;
    if nullif(trim(p.area), '') is null and nullif(trim(p.city), '') is null then
      out_fields := out_fields || 'area';
    end if;
    return out_fields;
  end if;

  if nullif(trim(p.full_name), '') is null then out_fields := out_fields || 'full_name'; end if;
  if p.date_of_birth is null then out_fields := out_fields || 'date_of_birth'; end if;
  if p.gender is null then out_fields := out_fields || 'gender'; end if;
  if nullif(trim(p.relationship), '') is null then out_fields := out_fields || 'relationship'; end if;
  if nullif(trim(p.marital_status), '') is null then out_fields := out_fields || 'marital_status'; end if;
  if nullif(trim(p.religion), '') is null then out_fields := out_fields || 'religion'; end if;
  if p.religion = 'Islam' and nullif(trim(p.sect), '') is null then out_fields := out_fields || 'sect'; end if;
  if nullif(trim(p.education), '') is null then out_fields := out_fields || 'education'; end if;
  if nullif(trim(p.profession), '') is null then out_fields := out_fields || 'profession'; end if;
  if nullif(trim(p.country), '') is null then out_fields := out_fields || 'country'; end if;
  if nullif(trim(p.area), '') is null then out_fields := out_fields || 'area'; end if;
  if p.created_at >= timestamptz '2026-11-16 03:15:00+00' and nullif(trim(p.house), '') is null then
    out_fields := out_fields || 'house';
  end if;
  if p.country = 'Pakistan' and (nullif(trim(p.home_city), '') is null or nullif(trim(p.city), '') is null) then
    out_fields := out_fields || 'city';
  end if;
  if coalesce(p.country, '') <> '' and p.country <> 'Pakistan'
     and nullif(trim(p.current_city_abroad), '') is null then
    out_fields := out_fields || 'current_city_abroad';
  end if;
  if nullif(trim(p.mobile), '') is null then out_fields := out_fields || 'mobile'; end if;
  if nullif(trim(p.email), '') is null then out_fields := out_fields || 'email'; end if;

  return out_fields;
end $$;

revoke execute on function public.admin_profile_missing_fields(uuid) from public, anon;
grant execute on function public.admin_profile_missing_fields(uuid) to authenticated, service_role;

commit;
