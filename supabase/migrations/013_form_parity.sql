-- Zoujj · Form parity with live WordPress popup (client-final):
-- home_city (required), brothers_married, sisters_married columns.

alter table public.profiles
  add column if not exists home_city text,
  add column if not exists brothers_married smallint,
  add column if not exists sisters_married smallint;

-- sensible default for existing members: home city = current city
update public.profiles set home_city = city where home_city is null and city is not null;

alter table public.profiles
  add constraint profiles_home_city_len check (home_city is null or (char_length(home_city) >= 2 and char_length(home_city) <= 60)),
  add constraint profiles_married_counts check (
    (brothers_married is null or (brothers_married >= 0 and brothers_married <= 20))
    and (sisters_married is null or (sisters_married >= 0 and sisters_married <= 20))
  );

-- Popup rule: Pakistan members must give Home City (province-filtered);
-- Current City (`city`) is optional. Overseas members give Overseas Country only.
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
    and (p.country <> 'Pakistan' or nullif(trim(p.home_city), '') is not null)
    and nullif(trim(p.mobile), '') is not null
    and nullif(trim(p.email), '') is not null
    and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
  false)
$$;
