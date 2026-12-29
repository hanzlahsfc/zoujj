-- Zoujj: client-requested profile fields (marriage timeline + years at address/city).
-- marriage_timeline stores the resolved value (SelectOther writes custom text for 'Others').
-- house_years / city_years are manual year counts (0-100), per client: no buckets.
-- member_profile gains the 3 columns so other members see them; admin_users gains a
-- p_timeline filter. is_complete is intentionally unchanged (existing members keep status).

alter table public.profiles
  add column if not exists marriage_timeline text,
  add column if not exists house_years smallint,
  add column if not exists city_years smallint;

alter table public.profiles
  add constraint profiles_marriage_timeline_len check (marriage_timeline is null or char_length(marriage_timeline) <= 80),
  add constraint profiles_house_years check (house_years is null or house_years between 0 and 100),
  add constraint profiles_city_years check (city_years is null or city_years between 0 and 100);

-- Return type changed: drop + recreate.
drop function public.member_profile(uuid);
create function public.member_profile(p_id uuid)
returns table(
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender public.gender_type,
  religion text, sect text, marital_status text, height_cm smallint,
  education text, profession text, comments text, bio text,
  photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status public.request_status, request_outgoing boolean,
  package_tier public.package_tier,
  marriage_timeline text, house_years smallint, city_years smallint
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_is_managed boolean;
  v_shortlisted boolean := false;
  ok boolean;
  wa_ok boolean;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;

  v_is_managed := public.is_viewer_admin_managed(me);
  if v_is_managed and p_id <> me then
    select exists (
      select 1 from public.managed_shortlists ms
      where ms.managed_user_id = me and ms.candidate_id = p_id
    ) into v_shortlisted;
    if not v_shortlisted then return; end if;
  end if;

  ok := public.is_connected(me, p_id);
  wa_ok := public.is_whatsapp_mutually_approved(me, p_id);

  return query
  select
    p.id,
    public.member_visible_name(p.full_name, p.id = me, ok),
    case
      when p.id = me then p.full_name
      when ok and public.reveal_full_name_when_connected() then p.full_name
      else null
    end,
    case when wa_ok and not p.is_admin_managed then p.mobile end,
    case when ok and not p.is_admin_managed then p.email end,
    p.city,
    coalesce(p.current_city_abroad, p.city),
    p.area,
    extract(year from age(p.date_of_birth))::int,
    p.gender,
    p.religion,
    p.sect,
    p.marital_status,
    p.height_cm,
    p.education,
    p.profession,
    p.comments,
    p.bio,
    case
      when p.id = me then coalesce(
        array(
          select ph.url from public.profile_photos ph
          where ph.user_id = p.id and ph.moderation = 'approved'
          order by ph.is_primary desc, ph.sort_order
        ),
        '{}'::text[]
      )
      else public.member_visible_photo_urls(p.id)
    end,
    p.photo_privacy,
    ok,
    r.id,
    r.status,
    r.sender_id = me,
    p.package_tier,
    p.marriage_timeline,
    p.house_years,
    p.city_years
  from public.profiles p
  left join lateral (
    select cr.* from public.contact_requests cr
    where (
      (cr.sender_id = me and cr.recipient_id = p.id)
      or (
        cr.sender_id = p.id
        and cr.recipient_id = me
        and cr.status::text not in ('pending_admin', 'admin_rejected')
      )
    )
    order by cr.created_at desc limit 1
  ) r on true
  where p.id = p_id
    and p.is_complete
    and (p.role = 'member' or p.id = me)
    and (p.is_visible or ok or p.id = me or (v_shortlisted and p.is_admin_managed))
    and (p.status = 'active' or p.id = me);
end $$;
revoke execute on function public.member_profile(uuid) from public, anon;
grant execute on function public.member_profile(uuid) to authenticated, service_role;

drop function public.admin_users(text, text, int, int);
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
      p_search is null or p_search = ''
      or u.email ilike '%' || p_search || '%'
      or p.full_name ilike '%' || p_search || '%'
      or p.mobile ilike '%' || p_search || '%'
      or p.id::text = p_search
      or ai.staff_code ilike '%' || p_search || '%'
      or ai.display_name ilike '%' || p_search || '%'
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
commit
