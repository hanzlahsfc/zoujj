-- Zoujj · Milestone 03: private member directory, contact requests (base),
-- name/mobile/email + photo privacy until a request is accepted.

-- ---------- contact requests (M07 adds point charging on top) ----------
create table public.contact_requests (
  id uuid primary key default uuid_generate_v4(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status request_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint contact_requests_pair unique (sender_id, recipient_id),
  constraint contact_requests_no_self check (sender_id <> recipient_id)
);
create index contact_requests_recipient_idx on public.contact_requests(recipient_id, status, created_at desc);
create index contact_requests_sender_idx on public.contact_requests(sender_id, status, created_at desc);

alter table public.contact_requests enable row level security;
create policy "requests: parties read" on public.contact_requests for select
  using (auth.uid() in (sender_id, recipient_id));
-- writes only through security-definer functions below

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

-- connected = an accepted request in either direction
create or replace function public.is_connected(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select a = b or exists (
    select 1 from public.contact_requests r
    where r.status = 'accepted'
      and ((r.sender_id = a and r.recipient_id = b) or (r.sender_id = b and r.recipient_id = a))
  ) and not public.is_blocked(a, b)
$$;

create or replace function public.first_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(split_part(trim(coalesce(full_name, '')), ' ', 1), ''), 'Member')
$$;

-- ---------- lock down raw profile reads ----------
-- Members no longer read other rows directly (that would leak full_name/mobile).
drop policy "profiles: members read" on public.profiles;
create policy "profiles: own read" on public.profiles for select using (auth.uid() = id);
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
create policy "profiles: admin read" on public.profiles for select using (public.is_admin());

drop policy "photos: members read" on public.profile_photos;
create policy "photos: own/connected/admin read" on public.profile_photos for select
  using (auth.uid() = user_id or public.is_connected(auth.uid(), user_id) or public.is_admin());

-- unblurred variants: only owner, connected members, admins can sign them
drop policy "photos bucket: own read" on storage.objects;
create policy "photos bucket: own/connected/admin read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_connected(auth.uid(), ((storage.foldername(name))[1])::uuid)
    or public.is_admin()
  ));

-- ---------- directory (keyset pagination) ----------
-- Cursor = (created_at, id) of the last row of the previous page, ordered newest first.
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
  profession text, education text, photo_key text, connected boolean, created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform public.require_complete_profile();
  return query
  select p.id, public.first_name(p.full_name), p.city, p.area,
         extract(year from age(p.date_of_birth))::int,
         p.gender, p.profession, p.education,
         (select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
         public.is_connected(me, p.id), p.created_at
  from public.profiles p
  where p.id <> me
    and p.is_complete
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

create index profiles_directory_idx on public.profiles(created_at desc, id desc) where is_complete;

-- ---------- single profile ----------
-- Identity fields (full name, mobile, email) only when connected; photo keys always
-- returned, but the caller can only sign unblurred variants when connected (storage RLS).
create or replace function public.member_profile(p_id uuid)
returns table (
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, area text, age int, gender gender_type, religion text, sect text, caste text,
  marital_status text, height_cm smallint, education text, profession text, bio text,
  photo_keys text[], connected boolean, request_id uuid, request_status request_status, request_outgoing boolean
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
         ok, r.id, r.status, r.sender_id = me
  from public.profiles p
  left join lateral (
    select cr.* from public.contact_requests cr
    where (cr.sender_id = me and cr.recipient_id = p.id) or (cr.sender_id = p.id and cr.recipient_id = me)
    order by cr.created_at desc limit 1
  ) r on true
  where p.id = p_id and p.is_complete and (p.role = 'member' or p.id = me);
end $$;

-- ---------- request actions (base, free) ----------
create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); rid uuid;
begin
  perform public.require_complete_profile();
  if p_recipient = me then raise exception 'cannot request yourself'; end if;
  if public.is_blocked(me, p_recipient) then raise exception 'not available'; end if;
  if not exists (select 1 from public.profiles where id = p_recipient and is_complete) then raise exception 'not available'; end if;
  if exists (select 1 from public.contact_requests where
      (sender_id = me and recipient_id = p_recipient) or (sender_id = p_recipient and recipient_id = me)) then
    raise exception 'request already exists';
  end if;
  insert into public.contact_requests (sender_id, recipient_id) values (me, p_recipient) returning id into rid;
  insert into public.events (user_id, event_type, target_id) values (me, 'contact_request.sent', p_recipient);
  return rid;
end $$;

create or replace function public.respond_contact_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.contact_requests
    set status = case when p_accept then 'accepted'::public.request_status else 'rejected'::public.request_status end,
        responded_at = now()
    where id = p_request and recipient_id = me and status = 'pending';
  if not found then raise exception 'request not found'; end if;
  insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.' || case when p_accept then 'accepted' else 'rejected' end, p_request, null);
end $$;

-- inbox/outbox with only display names (identity revealed via member_profile when accepted)
create or replace function public.my_contact_requests()
returns table (id uuid, other_id uuid, display_name text, outgoing boolean, status request_status, created_at timestamptz, photo_key text)
language sql stable security definer set search_path = '' as $$
  select r.id, o.id, public.first_name(o.full_name), r.sender_id = auth.uid(), r.status, r.created_at,
         (select ph.url from public.profile_photos ph where ph.user_id = o.id and ph.is_primary)
  from public.contact_requests r
  join public.profiles o on o.id = case when r.sender_id = auth.uid() then r.recipient_id else r.sender_id end
  where auth.uid() in (r.sender_id, r.recipient_id) and not public.is_blocked(r.sender_id, r.recipient_id)
  order by r.created_at desc
  limit 100
$$;
