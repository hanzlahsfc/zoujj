-- Zoujj: staff-created profiles were still invisible when the placeholder login
-- email lives only on the auth account.
--
-- 052 keyed the "staff-created" rule off profiles.email matching
-- managed-…@managed.zoujj.internal. But admin/website intake writes
-- `email: null` on profiles and keeps the placeholder on auth.users, so the
-- rule never matched and leads such as FazilatAbid stayed at is_complete=false
-- (and therefore invisible) even after 052.
--
-- Fix: persist the fact on the profile itself.
--   1. new profiles.is_staff_created flag, default false.
--   2. backfill it from auth.users where the login email is the managed
--      placeholder, or where the profile is already admin-managed.
--   3. profile_is_staff_created() reads the flag first, then falls back to the
--      old signals, so nothing regresses.
--   4. recompute every profile once.
--
-- New profiles: the admin create/approve action now sets is_staff_created = true
-- in the same update that writes the profile, so future leads never depend on
-- this backfill.
--
-- Safe to re-run.

begin;

alter table public.profiles
  add column if not exists is_staff_created boolean not null default false;

-- Backfill from the login account. Migrations run as postgres, so auth.users is
-- readable here; the runtime rule below never touches auth.users.
update public.profiles p
set is_staff_created = true
from auth.users u
where u.id = p.id
  and p.is_staff_created = false
  and (
    coalesce(p.is_admin_managed, false)
    or u.email like 'managed-%@managed.%'
    or u.email like 'pending-%@managed.%'
  );

create or replace function public.profile_is_staff_created(p public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p.is_staff_created, false)
      or coalesce(p.is_admin_managed, false)
      or coalesce(p.email like 'managed-%@managed.%', false)
$$;

do $$
declare
  v_changed int;
begin
  update public.profiles p
  set updated_at = now()
  where p.is_complete is distinct from public.profile_is_complete(p);

  get diagnostics v_changed = row_count;
  raise notice 'profiles recomputed: %', v_changed;
end $$;

commit;

-- Verification after applying (should return an empty array for FazilatAbid):
--   select public.admin_profile_missing_fields('a8c3d995-8e21-403a-85a1-fd0b2ef005e3');
--   select full_name, is_staff_created, is_complete, is_visible
--     from public.profiles where full_name ilike 'Fazilat%';
