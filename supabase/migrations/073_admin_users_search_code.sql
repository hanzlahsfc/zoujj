-- Admin member search: match profile code and general keywords (name, email,
-- mobile, city, area, caste, profession, staff ID) so staff can jump straight
-- to a profile from its code, e.g. LHR-F27-1-13593.
begin;

drop function public.admin_users(text, text, int, int, text);
create function public.admin_users(
  p_search text default null,
  p_status text default null,
  p_limit int default 25,
  p_offset int default 0,
  p_timeline text default null
) returns table(
  id uuid, email text, full_name text, city text, gender public.gender_type,
  role public.user_role, status public.account_status, is_complete boolean,
  photos int, created_at timestamptz, total bigint,
  package_tier public.package_tier, is_admin_managed boolean, is_profile_locked boolean,
  created_by_staff_code text, created_by_display_name text
) language plpgsql stable security definer set search_path = '' as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.assert_admin();
  return query
  select
    p.id, u.email::text, p.full_name, p.city, p.gender, p.role, p.status, p.is_complete,
    (select count(*)::int from public.profile_photos ph where ph.user_id = p.id),
    p.created_at,
    count(*) over (),
    p.package_tier, p.is_admin_managed, p.is_profile_locked,
    ai.staff_code,
    ai.display_name
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.managed_profile_attribution a on a.user_id = p.id
  left join public.admin_identities ai on ai.user_id = a.created_by
  where (
      q = ''
      or u.email ilike '%' || q || '%'
      or p.full_name ilike '%' || q || '%'
      or p.mobile ilike '%' || q || '%'
      or p.profile_code ilike '%' || q || '%'
      or p.city ilike '%' || q || '%'
      or p.area ilike '%' || q || '%'
      or p.caste ilike '%' || q || '%'
      or p.profession ilike '%' || q || '%'
      or p.id::text = q
      or ai.staff_code ilike '%' || q || '%'
      or ai.display_name ilike '%' || q || '%'
    )
    and (
      p_status is null or p_status = ''
      or (p_status = 'suspended' and p.status = 'suspended')
      or (p_status = 'incomplete' and not p.is_complete)
      or (p_status = 'complete' and p.is_complete)
      or (p_status = 'admin' and p.role = 'admin')
      or (p_status = 'managed' and p.is_admin_managed)
      or (p_status = 'big_package' and public.is_big_package_tier(p.package_tier))
      or (p_status like 'created_by:%' and ai.staff_code = upper(substr(p_status, 12)))
    )
    and (
      p_timeline is null or p_timeline = ''
      or (p_timeline = 'custom' and p.marriage_timeline is not null
          and p.marriage_timeline <> all (array['Within 1 to 6 Months', 'Within 6 Months to 1 Year', 'Within 1 to 2 Years']))
      or (p_timeline = 'unset' and p.marriage_timeline is null)
      or p.marriage_timeline = p_timeline
    )
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

revoke execute on function public.admin_users(text, text, int, int, text) from public, anon;
grant execute on function public.admin_users(text, text, int, int, text) to authenticated, service_role;
commit;
