-- Zoujj: expose the remaining family / household details on member profiles.
--
-- The member profile page and its admin PDF export were missing father/mother
-- occupation and birth city, house (own/rented), complexion and disability
-- details. Those columns exist on profiles; add them to member_profile so the
-- page can show the full profile. Visibility / contact / event rules match 060.
--
-- Safe to re-run.

begin;

drop function if exists public.member_profile(uuid);
create function public.member_profile(p_id uuid)
returns table(
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender public.gender_type,
  religion text, sect text, caste text, complexion text, marital_status text, height_cm smallint,
  education text, profession text, comments text, bio text,
  photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status public.request_status, request_outgoing boolean,
  package_tier public.package_tier,
  marriage_timeline text, house_years smallint, city_years smallint,
  monthly_income text, house text, house_size text,
  brothers smallint, sisters smallint,
  brothers_married smallint, sisters_married smallint,
  children_details text, children_count smallint, home_city text,
  father_occupation text, mother_occupation text,
  father_birth_city text, mother_birth_city text,
  disability text, disability_details text,
  event_id uuid, is_admin_managed boolean
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_is_managed boolean;
  v_shortlisted boolean := false;
  ok boolean;
  wa_ok boolean;
  v_me_event uuid;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;

  select p.event_id into v_me_event from public.profiles p where p.id = me;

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
    p.caste,
    p.complexion,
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
    p.city_years,
    p.monthly_income,
    p.house,
    p.house_size,
    p.brothers,
    p.sisters,
    p.brothers_married,
    p.sisters_married,
    p.children_details,
    p.children_count,
    p.home_city,
    p.father_occupation,
    p.mother_occupation,
    p.father_birth_city,
    p.mother_birth_city,
    p.disability,
    p.disability_details,
    p.event_id,
    coalesce(p.is_admin_managed, false)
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
    and p.event_id is not distinct from v_me_event
    and (p.is_visible or ok or p.id = me or (v_shortlisted and p.is_admin_managed))
    and (p.status = 'active' or p.id = me);
end $$;
revoke execute on function public.member_profile(uuid) from public, anon;
grant execute on function public.member_profile(uuid) to authenticated, service_role;

commit;
