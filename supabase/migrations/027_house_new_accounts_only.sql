-- Zoujj · House is compulsory only for accounts created from 2026-11-16 03:15 UTC
-- onward (client: "new accounts from now on"). Existing accounts are complete
-- without it. Cutoff must match HOUSE_REQUIRED_SINCE in src/lib/options.ts.
create or replace function public.profile_is_complete(p public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(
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
  false)
$$;

-- Restore accounts that 025 flipped incomplete only for missing house.
update public.profiles set updated_at = now() where nullif(trim(house), '') is null;
