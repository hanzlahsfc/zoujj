-- Zoujj · Privacy-first name masking (client decision, replaces 015's full names).
-- Before a request is accepted a member only sees the other side's first name +
-- last-name initial ("Ahmed Raza Khan" -> "Muhammad K.", "Ayesha Khan" -> "Ayesha K.").
-- After acceptance the full name is revealed everywhere. Admins still see real names
-- (admin RPCs keep first_name(), which returns the full name).

create or replace function public.masked_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  with parts as (
    select regexp_split_to_array(nullif(trim(coalesce(full_name, '')), ''), '\s+') p
  )
  select case
    when p is null then 'Member'
    when array_length(p, 1) <= 1 then p[1]
    else p[1] || ' ' || upper(left(p[array_length(p, 1)], 1)) || '.'
  end from parts
$$;

-- Requests list: masked while pending/rejected, full name once accepted.
create or replace function public.my_contact_requests()
returns table(id uuid, other_id uuid, display_name text, outgoing boolean, status request_status, created_at timestamptz, photo_key text)
language sql stable security definer set search_path = '' as $$
  select r.id, o.id,
         case when r.status = 'accepted' then o.full_name else public.masked_name(o.full_name) end,
         r.sender_id = auth.uid(), r.status, r.created_at,
         (select ph.url from public.profile_photos ph where ph.user_id = o.id and ph.moderation = 'approved' order by ph.is_primary desc, ph.sort_order limit 1)
  from public.contact_requests r
  join public.profiles o on o.id = case when r.sender_id = auth.uid() then r.recipient_id else r.sender_id end
  where auth.uid() in (r.sender_id, r.recipient_id) and not public.is_blocked(r.sender_id, r.recipient_id)
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.status = 'active' and me.is_complete)
  order by r.created_at desc
$$;

-- Member profile: masked headline until connected; full_name column already gated by `ok`.
create or replace function public.member_profile(p_id uuid)
returns table(id uuid, display_name text, full_name text, mobile text, email text, city text, current_city text, area text, age int, gender gender_type, religion text, sect text, marital_status text, height_cm smallint, education text, profession text, comments text, bio text, photo_keys text[], photo_privacy text, connected boolean, request_id uuid, request_status request_status, request_outgoing boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  ok boolean;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;
  ok := public.is_connected(me, p_id);
  return query
  select p.id, public.masked_name(p.full_name),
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

-- Directory cards: full name only for members you're already connected to.
drop function if exists public.directory_page(text, int, int, gender_type, text, text, text, text, boolean, timestamptz, uuid, int);
create or replace function public.directory_page(p_city text default null, p_age_min int default null, p_age_max int default null,
  p_gender gender_type default null, p_marital_status text default null, p_education text default null,
  p_profession text default null, p_sect text default null, p_overseas boolean default false,
  p_after_created timestamptz default null, p_after_id uuid default null, p_limit int default 12)
returns table(id uuid, display_name text, city text, current_city text, area text, age int, gender gender_type,
              profession text, education text, photo_key text, photo_privacy text, connected boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform public.require_complete_profile();
  return query
  select p.id,
         case when public.is_connected(me, p.id) then p.full_name else public.masked_name(p.full_name) end,
         p.city, coalesce(p.current_city_abroad, p.city), p.area,
         extract(year from age(p.date_of_birth))::int,
         p.gender, p.profession, p.education,
         (select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.moderation = 'approved' order by ph.is_primary desc, ph.sort_order limit 1),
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
