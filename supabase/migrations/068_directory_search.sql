-- Zoujj V0.3.0: privacy-safe member directory search.
-- Search is limited to already-visible profile fields and the masked name.

begin;

drop function if exists public.directory_page(
  text, int, int, public.gender_type, text, text, text, text, boolean, timestamptz, uuid, int
);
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
  photo_privacy text, connected boolean, created_at timestamptz, package_tier public.package_tier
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
    p.package_tier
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
