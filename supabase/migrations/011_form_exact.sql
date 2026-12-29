-- Zoujj · exact rebuild of the original WordPress/Elementor profile form.
-- Adds the remaining columns the original form collects (contact email and the
-- conditional disability fields) and updates the server-side completion rule
-- to the original form's required field set.
-- Note: preference/partner columns and `caste`/`bio` stay in place — the
-- wizard simply no longer collects them.

alter table public.profiles
  add column email text,
  add column disability text,
  add column disability_details text;

alter table public.profiles
  add constraint profiles_email_len check (email is null or char_length(email) <= 254),
  add constraint profiles_disability_len check (disability is null or char_length(disability) <= 10),
  add constraint profiles_disability_details_len check (disability_details is null or char_length(disability_details) <= 200);

-- Completion = original form's required fields + at least one photo.
-- City is only required for members living in Pakistan (overseas members pick
-- an "Overseas Countries" entry instead of a province/city).
create or replace function public.profile_is_complete(p public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(
    nullif(trim(p.full_name), '') is not null
    and p.date_of_birth is not null
    and p.gender is not null
    and nullif(trim(p.relationship), '') is not null
    and nullif(trim(p.marital_status), '') is not null
    and nullif(trim(p.religion), '') is not null
    and nullif(trim(p.education), '') is not null
    and nullif(trim(p.profession), '') is not null
    and nullif(trim(p.country), '') is not null
    and nullif(trim(p.area), '') is not null
    and (p.country <> 'Pakistan' or nullif(trim(p.city), '') is not null)
    and nullif(trim(p.mobile), '') is not null
    and nullif(trim(p.email), '') is not null
    and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
  false)
$$;

-- Re-evaluate existing rows against the new rule.
update public.profiles set updated_at = now();
