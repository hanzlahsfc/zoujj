-- Zoujj · House (own/rented) is required for profile completion (client request).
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
    and nullif(trim(p.house), '') is not null
    and (p.country <> 'Pakistan' or (nullif(trim(p.home_city), '') is not null and nullif(trim(p.city), '') is not null))
    and (p.country = 'Pakistan' or nullif(trim(p.current_city_abroad), '') is not null)
    and nullif(trim(p.mobile), '') is not null
    and nullif(trim(p.email), '') is not null
    and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
  false)
$$;

-- Re-evaluate: profiles missing house drop out of the directory until filled.
update public.profiles set updated_at = now() where nullif(trim(house), '') is null;
