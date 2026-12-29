-- Zoujj · Milestone 02: structured profile, preferences, private photo pipeline,
-- backend-enforced completion gating.
-- (002 is reserved for referrals on milestone-06-referral.)

-- ---------- profile fields ----------
alter table public.profiles
  add column area text,                -- general area only (e.g. "Bahria Town"), never an address
  add column mobile text,
  add column marital_status text,
  add column caste text,
  add column sect text,
  add column height_cm smallint;

-- general-area guard: short, no house/street numbers
alter table public.profiles
  add constraint profiles_area_general check (
    area is null or (char_length(area) between 2 and 60 and area !~ '\d{2,}' and area !~* '\m(house|plot|street|st\.|flat|apartment|block\s*\d)')
  ),
  add constraint profiles_city_len check (city is null or char_length(city) between 2 and 60),
  add constraint profiles_mobile_fmt check (mobile is null or mobile ~ '^\+?[0-9]{10,15}$'),
  add constraint profiles_bio_len check (bio is null or char_length(bio) <= 1500),
  add constraint profiles_height check (height_cm is null or height_cm between 120 and 230),
  add constraint profiles_dob_adult check (date_of_birth is null or date_of_birth <= (current_date - interval '18 years'));

alter table public.preferences
  add column preferred_profession text,
  add column preferred_caste text,
  add column preferred_marital_status text,
  add constraint preferences_age check (
    (age_min is null or age_min between 18 and 80) and (age_max is null or age_max between 18 and 80)
    and (age_min is null or age_max is null or age_min <= age_max)
  );

-- ---------- photos ----------
-- url = storage key prefix "<user_id>/<uuid>" ; variants live under it:
--   photos bucket:      thumb.webp thumb.jpg medium.webp medium.jpg
--   photos-blur bucket: blur.webp blur.jpg
alter table public.profile_photos
  add column storage_key uuid not null default uuid_generate_v4(),
  add constraint profile_photos_key unique (storage_key);

-- max 3 photos per member
create or replace function public.limit_profile_photos()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.profile_photos where user_id = new.user_id) >= 3 then
    raise exception 'photo limit reached (max 3)';
  end if;
  return new;
end $$;
create trigger profile_photos_limit before insert on public.profile_photos
  for each row execute function public.limit_profile_photos();

-- atomic primary switch (one_primary_photo unique index from 001 enforces exactly-one)
create or replace function public.set_primary_photo(photo uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.profile_photos where id = photo and user_id = me) then
    raise exception 'photo not found';
  end if;
  update public.profile_photos set is_primary = false where user_id = me and is_primary and id <> photo;
  update public.profile_photos set is_primary = true where id = photo;
end $$;

-- on delete of the primary, promote the next photo
create or replace function public.promote_primary_photo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.is_primary then
    update public.profile_photos set is_primary = true
      where id = (select id from public.profile_photos where user_id = old.user_id order by sort_order, created_at limit 1);
  end if;
  return null;
end $$;
create trigger profile_photos_promote after delete on public.profile_photos
  for each row execute function public.promote_primary_photo();

-- ---------- completion gating (server-side truth) ----------
create or replace function public.profile_is_complete(p public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(
    nullif(trim(p.full_name), '') is not null
    and p.date_of_birth is not null
    and p.gender is not null
    and nullif(trim(p.city), '') is not null
    and nullif(trim(p.area), '') is not null
    and nullif(trim(p.education), '') is not null
    and nullif(trim(p.profession), '') is not null
    and nullif(trim(p.mobile), '') is not null
    and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.is_primary),
  false)
$$;

-- members can never set is_complete themselves: recomputed on every write
create or replace function public.profiles_recompute_complete()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.is_complete := public.profile_is_complete(new);
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_recompute_complete before insert or update on public.profiles
  for each row execute function public.profiles_recompute_complete();

create or replace function public.photos_touch_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set updated_at = now() where id = coalesce(new.user_id, old.user_id);
  return null;
end $$;
create trigger profile_photos_touch after insert or update or delete on public.profile_photos
  for each row execute function public.photos_touch_profile();

create or replace function public.require_complete_profile()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_complete) then
    raise exception 'profile incomplete' using errcode = 'P0001', hint = 'complete_profile';
  end if;
end $$;

create policy "prefs: own insert" on public.preferences for insert with check (auth.uid() = user_id);

-- ---------- storage: private buckets, owner-folder policies ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 5242880, array['image/webp','image/jpeg']),
  ('photos-blur', 'photos-blur', false, 1048576, array['image/webp','image/jpeg'])
on conflict (id) do nothing;

create policy "photos bucket: own write" on storage.objects for insert to authenticated
  with check (bucket_id in ('photos','photos-blur') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos bucket: own delete" on storage.objects for delete to authenticated
  using (bucket_id in ('photos','photos-blur') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos bucket: own read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
-- blurred previews are signable by any signed-in member (that's the point of them)
create policy "photos-blur bucket: members read" on storage.objects for select to authenticated
  using (bucket_id = 'photos-blur');
