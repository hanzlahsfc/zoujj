-- Zoujj V0.3.3: profile code age must stay aligned with the member's current
-- age, e.g. H.Z.A, 58 shows LHR-M58-2-47220 instead of LHR-M57-2-47220.
--
-- The age segment is refreshed whenever a profile changes and daily via
-- pg_cron. directory_page also computes it on read so the card never lags
-- behind the date rollover.
--
-- Safe to re-run.

create extension if not exists pg_cron with schema pg_catalog;

begin;

-- Return the code with its age segment replaced by the member's current age.
-- The random suffix, city, gender and marriage segments stay unchanged.
create or replace function public.profile_code_with_current_age(p_code text, p_dob date)
returns text language plpgsql stable set search_path = '' as $$
declare
  v_age int;
begin
  if p_code is null or p_dob is null then
    return p_code;
  end if;
  if p_code !~ '^[A-Z]{3}-[A-Z][0-9]+-[12]-[0-9]{5}$' then
    return p_code;
  end if;
  v_age := greatest(18, extract(year from age(current_date, p_dob))::int);
  return split_part(p_code, '-', 1) || '-' || left(split_part(p_code, '-', 2), 1)
    || v_age::text || '-' || split_part(p_code, '-', 3) || '-' || split_part(p_code, '-', 4);
end $$;

-- Return the code with its marriage segment mapped from the current status.
create or replace function public.profile_code_with_marriage(p_code text, p_marital_status text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_code ~ '^[A-Z]{3}-[A-Z][0-9]+-[12]-[0-9]{5}$' then
      split_part(p_code, '-', 1) || '-' || split_part(p_code, '-', 2) || '-'
        || public.profile_marriage_code(p_marital_status) || '-' || split_part(p_code, '-', 4)
    when p_code ~ '^[A-Z]{3}-[A-Z][0-9]+-[0-9]{5}$' then
      split_part(p_code, '-', 1) || '-' || split_part(p_code, '-', 2) || '-'
        || public.profile_marriage_code(p_marital_status) || '-' || split_part(p_code, '-', 3)
    else p_code
  end
$$;

-- Assign a code when the profile first becomes complete. Every later update
-- keeps the age and marriage segments aligned with the profile.
create or replace function public.set_profile_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_city text;
begin
  if new.profile_code is null and new.is_complete = true then
    v_city := coalesce(
      nullif(trim(coalesce(new.city, '')), ''),
      nullif(trim(coalesce(new.current_city_abroad, '')), ''),
      nullif(trim(coalesce(new.home_city, '')), ''),
      nullif(trim(coalesce(new.country, '')), ''),
      'Unknown'
    );
    new.profile_code := public.assign_profile_code(v_city, new.gender, new.date_of_birth, new.marital_status);
  elsif new.profile_code is not null then
    new.profile_code := public.profile_code_with_current_age(new.profile_code, new.date_of_birth);
    new.profile_code := public.profile_code_with_marriage(new.profile_code, new.marital_status);
  end if;
  return new;
end $$;

drop trigger if exists profiles_set_code on public.profiles;
create trigger profiles_set_code
  before insert or update
  on public.profiles for each row execute function public.set_profile_code();

-- Refresh all stored codes whose age segment is out of date. Returns the
-- number of profiles changed. Run daily by pg_cron as well as by migration.
create or replace function public.refresh_profile_code_ages()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_code text;
  v_count int := 0;
begin
  for r in
    select p.id, p.profile_code, p.date_of_birth
    from public.profiles p
    where p.profile_code is not null
      and p.date_of_birth is not null
      and p.profile_code ~ '^[A-Z]{3}-[A-Z][0-9]+-[12]-[0-9]{5}$'
  loop
    v_code := public.profile_code_with_current_age(r.profile_code, r.date_of_birth);
    if v_code is distinct from r.profile_code then
      update public.profiles
      set profile_code = v_code
      where id = r.id and profile_code = r.profile_code;
      if found then
        v_count := v_count + 1;
      end if;
    end if;
  end loop;
  return v_count;
end $$;

revoke execute on function public.refresh_profile_code_ages() from public, anon, authenticated;
grant execute on function public.refresh_profile_code_ages() to service_role;

-- Fix all codes that went stale on a birthday.
select public.refresh_profile_code_ages();

-- Daily at 00:05 UTC, just after current_date advances.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'select cron.unschedule(''zoujj-sync-profile-code-ages'') where exists (select 1 from cron.job where jobname = ''zoujj-sync-profile-code-ages'')';
    execute 'select cron.schedule(''zoujj-sync-profile-code-ages'', ''5 0 * * *'', ''select public.refresh_profile_code_ages();'')';
  end if;
end $do$;

-- Expose the current-age profile_code on directory_page for the card label,
-- and match search against both the displayed and stored code.
drop function if exists public.directory_page(
  text, int, int, public.gender_type, text, text, text, text, boolean, timestamptz, uuid, int, text
);

create function public.directory_page(
  p_city text default null,
  p_age_min int default null,
  p_age_max int default null,
  p_gender public.gender_type default null,
  p_marital_status text default null,
  p_education text default null,
  p_profession text default null,
  p_sect text default null,
  p_overseas boolean default false,
  p_after_created timestamptz default null,
  p_after_id uuid default null,
  p_limit int default 12,
  p_search text default null
) returns table(
  id uuid, display_name text, city text, current_city text, area text, age int,
  gender public.gender_type, profession text, education text, photo_key text,
  photo_privacy text, connected boolean, created_at timestamptz, package_tier public.package_tier,
  profile_code text
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_is_managed boolean;
  v_me_event uuid;
  v_search text := left(lower(btrim(coalesce(p_search, ''))), 100);
begin
  perform public.require_complete_profile();
  v_is_managed := public.is_viewer_admin_managed(me);
  select p.event_id into v_me_event from public.profiles p where p.id = me;

  return query
  select
    p.id,
    public.masked_name(p.full_name),
    p.city,
    coalesce(p.current_city_abroad, p.city),
    p.area,
    extract(year from age(p.date_of_birth))::int,
    p.gender,
    p.profession,
    p.education,
    public.member_visible_primary_photo_url(p.id),
    p.photo_privacy,
    public.is_connected(me, p.id),
    p.created_at,
    p.package_tier,
    public.profile_code_with_current_age(p.profile_code, p.date_of_birth)
  from public.profiles p
  where p.id <> me
    and p.is_complete
    and p.status = 'active'
    and p.role = 'member'
    and p.event_id is not distinct from v_me_event
    and not public.is_blocked(me, p.id)
    and (
      case
        when v_is_managed then exists (
          select 1 from public.managed_shortlists ms
          where ms.managed_user_id = me and ms.candidate_id = p.id
        ) and (p.is_visible or p.is_admin_managed)
        else p.is_visible
      end
    )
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
    and (
      v_search = ''
      or strpos(lower(public.masked_name(p.full_name)), v_search) > 0
      or strpos(lower(coalesce(p.city, '')), v_search) > 0
      or strpos(lower(coalesce(p.current_city_abroad, '')), v_search) > 0
      or strpos(lower(coalesce(p.area, '')), v_search) > 0
      or strpos(lower(coalesce(p.profession, '')), v_search) > 0
      or strpos(lower(coalesce(p.education, '')), v_search) > 0
      or strpos(lower(coalesce(p.profile_code, '')), v_search) > 0
      or strpos(lower(coalesce(public.profile_code_with_current_age(p.profile_code, p.date_of_birth), '')), v_search) > 0
    )
    and (p_after_created is null or (p.created_at, p.id) < (p_after_created, p_after_id))
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;

revoke execute on function public.directory_page(
  text, int, int, public.gender_type, text, text, text, text, boolean, timestamptz, uuid, int, text
) from public, anon;
grant execute on function public.directory_page(
  text, int, int, public.gender_type, text, text, text, text, boolean, timestamptz, uuid, int, text
) to authenticated, service_role;

commit;
