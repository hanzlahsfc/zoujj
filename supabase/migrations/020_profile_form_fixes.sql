-- Profile form bug fixes (apply after 019)
-- Adds: current_city_abroad for overseas members, updates constraints for location,
-- mobile format, and married siblings validation. Backwards compatible.

-- 1. Add current_city_abroad field and drop old constraints
alter table public.profiles
  add column if not exists current_city_abroad text;

alter table public.profiles drop constraint if exists profiles_current_city_abroad_len;
alter table public.profiles
  add constraint profiles_current_city_abroad_len check (
    current_city_abroad is null or (char_length(current_city_abroad) >= 2 and char_length(current_city_abroad) <= 60)
  );

-- Drop old constraints FIRST (before any row updates)
alter table public.profiles drop constraint if exists profiles_area_general;
alter table public.profiles drop constraint if exists profiles_mobile_fmt;

-- 2. Clean all data (mobile, siblings, AND Dusk/AJK/Pakistan updates)

-- Clean mobile data
-- Add 0 prefix to 10-digit Pakistani mobiles starting with 3
update public.profiles set mobile = '0' || mobile where mobile ~ '^3\d{9}$';
-- Add + prefix to 12-digit numbers starting with 92
update public.profiles set mobile = '+' || mobile where mobile ~ '^92\d{10}$';
-- Convert 00 prefix to + for international numbers
update public.profiles set mobile = '+' || substr(mobile, 3) where mobile ~ '^00\d{10,14}$';
-- Null any mobile that still doesn't match the new format
update public.profiles set mobile = null 
  where mobile is not null 
    and mobile !~ '^(03\d{9}|\+92\d{10}|\+\d{10,14})$';

-- Clean married siblings data
update public.profiles 
  set brothers_married = least(brothers_married, coalesce(brothers, 0)),
      sisters_married = least(sisters_married, coalesce(sisters, 0))
  where brothers_married is not null or sisters_married is not null;

-- Data migrations: normalize old data values
update public.profiles set complexion = 'Dusky / سانولا' where complexion = 'Dusk / سانولا';
update public.profiles set province = 'Azad Jammu and Kashmir' where province = 'Azad Jammu And Kashmir';
update public.profiles set country = 'Pakistan' where country = 'پاکستانPakistan';

-- 3. Clean area data before adding new constraint
-- Translate curly apostrophes and en/em dashes to straight versions
update public.profiles set area = translate(area, '’‘–—', '''''--') where area ~ '[’‘–—]';
-- Strip any characters not in the allowed set (letters, digits, spaces, -/,.()&', Arabic)
update public.profiles set area = nullif(btrim(regexp_replace(area, '[^a-zA-Z0-9\s\-\/,.()&''\u0600-\u06FF]', '', 'g')), '') 
  where area !~ '^[a-zA-Z0-9\s\-\/,.()&''\u0600-\u06FF]+$';
-- Null areas shorter than 2 characters
update public.profiles set area = null where area is not null and char_length(area) < 2;

-- 4. Add new constraints, validate, redefine functions, final update

-- Update area constraint to allow letters, numbers, spaces, hyphens, slashes, commas, dots, parentheses, ampersands, apostrophes, and Urdu
alter table public.profiles drop constraint if exists profiles_area_len;
alter table public.profiles
  add constraint profiles_area_len check (
    area is null or (char_length(area) >= 2 and char_length(area) <= 60 and area ~ '^[a-zA-Z0-9\s\-\/,.()&''\u0600-\u06FF]+$')
  ) not valid;

-- Update mobile constraint to accept Pakistani format (03XXXXXXXXX or +92...) or international (+digits)
alter table public.profiles drop constraint if exists profiles_mobile_format;
alter table public.profiles
  add constraint profiles_mobile_format check (
    mobile is null or (char_length(mobile) between 10 and 20 and mobile ~ '^(03\d{9}|\+92\d{10}|\+\d{10,14})$')
  ) not valid;

-- Validate married siblings count <= total siblings
alter table public.profiles drop constraint if exists profiles_married_counts;
alter table public.profiles
  add constraint profiles_married_counts check (
    (brothers_married is null or (brothers_married >= 0 and brothers_married <= coalesce(brothers, 0)))
    and (sisters_married is null or (sisters_married >= 0 and sisters_married <= coalesce(sisters, 0)))
  ) not valid;

-- Validate constraints on existing data after cleanup
alter table public.profiles validate constraint profiles_area_len;
alter table public.profiles validate constraint profiles_mobile_format;
alter table public.profiles validate constraint profiles_married_counts;

-- Update profile completion: Sect required for Islam, Current City for Pakistan, current_city_abroad for Overseas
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
    and (p.country <> 'Pakistan' or (nullif(trim(p.home_city), '') is not null and nullif(trim(p.city), '') is not null))
    and (p.country = 'Pakistan' or nullif(trim(p.current_city_abroad), '') is not null)
    and nullif(trim(p.mobile), '') is not null
    and nullif(trim(p.email), '') is not null
    and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
  false)
$$;

-- Update directory_page RPC: normalize city matching on both sides, add p_overseas, return current_city
drop function if exists public.directory_page(text, int, int, gender_type, text, text, text, text, timestamptz, uuid, int);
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
         (select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
         p.photo_privacy, public.is_connected(me, p.id), p.created_at
  from public.profiles p
  where p.id <> me
    and p.is_complete
    and p.is_visible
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

-- Update member_profile RPC: add current_city and comments (with bio fallback), remove caste
-- Start from 012's member_profile exactly, keeping all visibility and request logic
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
         array(select ph.url from public.profile_photos ph where ph.user_id = p.id order by ph.is_primary desc, ph.sort_order),
         p.photo_privacy, ok, r.id, r.status, r.sender_id = me
  from public.profiles p
  left join lateral (
    select cr.* from public.contact_requests cr
    where (cr.sender_id = me and cr.recipient_id = p.id) or (cr.sender_id = p.id and cr.recipient_id = me)
    order by cr.created_at desc limit 1
  ) r on true
  where p.id = p_id and p.is_complete and (p.role = 'member' or p.id = me)
    and (p.is_visible or ok or p.id = me);
end $$;

-- Re-evaluate existing profiles to mark incomplete ones (after all constraints are validated)
update public.profiles set updated_at = now();

comment on column public.profiles.current_city_abroad is 'Free-text city for overseas members (required when country is not Pakistan)';
comment on constraint profiles_area_len on public.profiles is 'Area: 2-60 chars, letters/digits/spaces/hyphens/slashes/commas/dots/parentheses/ampersands/apostrophes/Urdu';
comment on constraint profiles_mobile_format on public.profiles is 'Mobile: Pakistani (03XXXXXXXXX or +92...) or international (+digits), 10-20 chars';
comment on constraint profiles_married_counts on public.profiles is 'Married siblings count cannot exceed total siblings';
