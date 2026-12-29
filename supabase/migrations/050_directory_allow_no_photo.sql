-- Directory rule: a regular member profile no longer needs a photo to be
-- complete. Admin-managed profiles already skipped the photo requirement.
-- Everything else in the completion rule stays the same.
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
      and nullif(trim(p.email), '') is not null,
      false
    )
  end
$$;

-- Recompute every profile so rows that only lacked a photo become complete.
update public.profiles p
set updated_at = now()
where not p.is_complete
  and public.profile_is_complete(p);

-- Free profiles created by staff from a website submission keep their auth
-- email internal and their contact email in managed_client_contacts. Copy it
-- into profiles.email so the completion rule can see it.
update public.profiles p
set email = c.contact_email
from public.managed_client_contacts c
where c.user_id = p.id
  and p.email is null
  and not p.is_admin_managed
  and c.contact_email is not null;
