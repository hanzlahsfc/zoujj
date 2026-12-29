-- Zoujj · Privacy controls: profile visibility, photo-privacy enforcement,
-- member block list support for the Security page.

alter table public.profiles add column if not exists is_visible boolean not null default true;
-- members toggle this via the existing "profiles: own write" UPDATE policy

-- ---------- directory: hidden members excluded, photo_privacy returned ----------
drop function if exists public.directory_page(text, int, int, gender_type, timestamptz, uuid, int);
create or replace function public.directory_page(
  p_city text default null,
  p_age_min int default null,
  p_age_max int default null,
  p_gender gender_type default null,
  p_after_created timestamptz default null,
  p_after_id uuid default null,
  p_limit int default 12
) returns table (
  id uuid, display_name text, city text, area text, age int, gender gender_type,
  profession text, education text, photo_key text, photo_privacy text, connected boolean, created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform public.require_complete_profile();
  return query
  select p.id, public.first_name(p.full_name), p.city, p.area,
         extract(year from age(p.date_of_birth))::int,
         p.gender, p.profession, p.education,
         (select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
         p.photo_privacy,
         public.is_connected(me, p.id), p.created_at
  from public.profiles p
  where p.id <> me
    and p.is_complete
    and p.is_visible
    and p.role = 'member'
    and not public.is_blocked(me, p.id)
    and (p_city is null or p.city ilike p_city)
    and (p_gender is null or p.gender = p_gender)
    and (p_age_min is null or p.date_of_birth <= (current_date - make_interval(years => p_age_min)))
    and (p_age_max is null or p.date_of_birth > (current_date - make_interval(years => p_age_max + 1)))
    and (p_after_created is null or (p.created_at, p.id) < (p_after_created, p_after_id))
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;

-- ---------- single profile: hidden members only visible to connections ----------
drop function if exists public.member_profile(uuid);
create or replace function public.member_profile(p_id uuid)
returns table (
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, area text, age int, gender gender_type, religion text, sect text, caste text,
  marital_status text, height_cm smallint, education text, profession text, bio text,
  photo_keys text[], photo_privacy text, connected boolean, request_id uuid, request_status request_status, request_outgoing boolean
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
         p.city, p.area, extract(year from age(p.date_of_birth))::int, p.gender,
         p.religion, p.sect, p.caste, p.marital_status, p.height_cm, p.education, p.profession, p.bio,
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

-- ---------- requests to hidden members are not available ----------
create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); rid uuid;
begin
  perform public.require_complete_profile();
  if p_recipient = me then raise exception 'cannot request yourself'; end if;
  if public.is_blocked(me, p_recipient) then raise exception 'not available'; end if;
  if not exists (select 1 from public.profiles where id = p_recipient and is_complete and is_visible) then raise exception 'not available'; end if;
  if exists (select 1 from public.contact_requests where
      (sender_id = me and recipient_id = p_recipient) or (sender_id = p_recipient and recipient_id = me)) then
    raise exception 'request already exists';
  end if;
  insert into public.contact_requests (sender_id, recipient_id) values (me, p_recipient) returning id into rid;
  insert into public.events (user_id, event_type, target_id) values (me, 'contact_request.sent', p_recipient);
  return rid;
end $$;

-- ---------- my block list (display names only) ----------
create or replace function public.my_blocks()
returns table (blocked_id uuid, display_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.blocked_id, public.first_name(p.full_name), b.created_at
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc
$$;
