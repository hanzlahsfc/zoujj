-- Directory: extend filters (marital_status, education, profession, sect)
-- NOTE: This migration must be applied AFTER PR #2's migrations (014-018).
-- It extends the directory_page RPC to accept additional optional filter params.

drop function if exists public.directory_page(text, int, int, gender_type, timestamptz, uuid, int);

create or replace function public.directory_page(
  p_city text default null,
  p_age_min int default null,
  p_age_max int default null,
  p_gender gender_type default null,
  p_marital_status text default null,
  p_education text default null,
  p_profession text default null,
  p_sect text default null,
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
         p.photo_privacy, public.is_connected(me, p.id), p.created_at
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
    and (p_marital_status is null or p.marital_status = p_marital_status)
    and (p_education is null or p.education = p_education)
    and (p_profession is null or p.profession = p_profession)
    and (p_sect is null or p.sect = p_sect)
    and (p_after_created is null or (p.created_at, p.id) < (p_after_created, p_after_id))
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;
