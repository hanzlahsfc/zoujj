-- Zoujj V0.3.1: profile codes include the marriage number (1 = First Marriage,
-- 2 = Second Marriage), e.g. LHR-G29-1-56643, and the member directory returns
-- the code so cards without a visible photo can show it.
--
-- Safe to re-run.

begin;

-- Map the two profile marital categories to the code segment.
create or replace function public.profile_marriage_code(p_marital_status text)
returns text language sql immutable set search_path = '' as $$
  select case
    when lower(btrim(coalesce(p_marital_status, ''))) in (
      'second marriage', 'divorced', 'widowed', 'separated'
    ) then '2'
    else '1'
  end
$$;

-- Generate a unique LHR-B23-1-90435 style code for a member.
drop function if exists public.assign_profile_code(text, public.gender_type, date, text);
create function public.assign_profile_code(
  p_city text,
  p_gender public.gender_type,
  p_dob date,
  p_marital_status text
)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_city text := public.profile_city_code(p_city);
  v_gender text := case p_gender when 'male' then 'B' when 'female' then 'G' else 'X' end;
  v_age int := case when p_dob is not null then greatest(18, extract(year from age(current_date, p_dob))::int) else 0 end;
  v_marriage text := public.profile_marriage_code(p_marital_status);
  v_code text;
  i int;
begin
  for i in 1..100 loop
    v_code := v_city || '-' || v_gender || v_age::text || '-' || v_marriage || '-' || lpad((floor(random() * 90000) + 10000)::int::text, 5, '0');
    exit when not exists (select 1 from public.profiles where profile_code = v_code);
  end loop;
  return v_code;
end $$;

-- Assign a code once the profile becomes complete; keep it stable afterwards.
-- If the marital category is corrected later, only the marriage segment changes.
create or replace function public.set_profile_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_city text;
  v_marriage text;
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
  elsif tg_op = 'UPDATE' then
    if new.profile_code is not null and new.marital_status is distinct from old.marital_status then
      v_marriage := public.profile_marriage_code(new.marital_status);
      if new.profile_code ~ '^[A-Z]{3}-[A-Z][0-9]+-[12]-[0-9]{5}$' then
        new.profile_code := regexp_replace(
          new.profile_code,
          '^([A-Z]{3}-[A-Z][0-9]+)-[12]-([0-9]{5})$',
          '\1-' || v_marriage || '-\2'
        );
      elsif new.profile_code ~ '^[A-Z]{3}-[A-Z][0-9]+-[0-9]{5}$' then
        new.profile_code := regexp_replace(
          new.profile_code,
          '^([A-Z]{3}-[A-Z][0-9]+)-([0-9]{5})$',
          '\1-' || v_marriage || '-\2'
        );
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_set_code on public.profiles;
create trigger profiles_set_code
  before insert or update of is_complete, city, current_city_abroad, home_city, country, gender, date_of_birth, marital_status
  on public.profiles for each row execute function public.set_profile_code();

-- The old three-argument generator is no longer used.
drop function if exists public.assign_profile_code(text, public.gender_type, date);

-- Backfill existing codes into the new CITY-GENDER+AGE-MARRIAGE-5DIGITS format.
do $$
declare
  r record;
  v_code text;
begin
  for r in
    select p.id, p.profile_code, p.marital_status
    from public.profiles p
    where p.profile_code is not null
      and p.profile_code ~ '^[A-Z]{3}-[A-Z][0-9]+-[0-9]{5}$'
  loop
    v_code := regexp_replace(
      r.profile_code,
      '^([A-Z]{3}-[A-Z][0-9]+)-([0-9]{5})$',
      '\1-' || public.profile_marriage_code(r.marital_status) || '-\2'
    );
    update public.profiles
    set profile_code = v_code
    where id = r.id and profile_code = r.profile_code;
  end loop;
end $$;

-- Expose profile_code on directory_page for the no-photo card label.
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
    p.profile_code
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
