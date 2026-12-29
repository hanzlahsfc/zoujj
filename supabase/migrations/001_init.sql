-- Zoujj · Milestone 01: core schema + roles
create extension if not exists "uuid-ossp";

create type user_role as enum ('member', 'admin');
create type gender_type as enum ('male', 'female');
create type visibility_state as enum ('hidden', 'partial', 'full');
create type request_status as enum ('pending', 'accepted', 'rejected');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'member',
  full_name text,
  date_of_birth date,
  gender gender_type,
  city text,
  country text default 'Pakistan',
  religion text,
  education text,
  profession text,
  bio text,
  primary_photo_url text,
  is_complete boolean not null default false,
  is_vip boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profile_photos (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  url text not null,
  is_primary boolean not null default false,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);
create unique index one_primary_photo on public.profile_photos(user_id) where is_primary;

create table public.preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  age_min smallint,
  age_max smallint,
  preferred_gender gender_type,
  preferred_city text,
  preferred_education text,
  updated_at timestamptz not null default now()
);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  target_id uuid,
  meta jsonb,
  created_at timestamptz not null default now()
);
create index events_user_idx on public.events(user_id, event_type, created_at);

-- auto-create profile row on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, primary_photo_url)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'avatar_url');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- block role/VIP self-escalation (service_role bypasses)
create or replace function public.guard_profile_privileged()
returns trigger language plpgsql as $$
begin
  if (new.role is distinct from old.role or new.is_vip is distinct from old.is_vip)
     and coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'cannot modify role or vip flag';
  end if;
  return new;
end $$;

create trigger guard_profile_privileged
  before update on public.profiles
  for each row execute function public.guard_profile_privileged();

-- RLS
alter table public.profiles enable row level security;
alter table public.profile_photos enable row level security;
alter table public.preferences enable row level security;
alter table public.blocks enable row level security;
alter table public.events enable row level security;

create policy "profiles: members read" on public.profiles for select using (auth.role() = 'authenticated');
create policy "profiles: own write" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "photos: members read" on public.profile_photos for select using (auth.role() = 'authenticated');
create policy "photos: own insert" on public.profile_photos for insert with check (auth.uid() = user_id);
create policy "photos: own update" on public.profile_photos for update using (auth.uid() = user_id);
create policy "photos: own delete" on public.profile_photos for delete using (auth.uid() = user_id);
create policy "prefs: own read" on public.preferences for select using (auth.uid() = user_id);
create policy "prefs: own write" on public.preferences for all using (auth.uid() = user_id);
create policy "blocks: own" on public.blocks for all using (auth.uid() = blocker_id);
create policy "events: own insert" on public.events for insert with check (auth.uid() = user_id);
create policy "events: admin read" on public.events for select using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
