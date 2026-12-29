-- Zoujj: event members follow the normal package rules.
--
-- The client decided on 15 Dec that the 5 contact event limit should not exist.
-- Members of an event now spend contact credits exactly like everyone else, and
-- a member with no credits sees the same "no contact points" message as a main
-- member. Event scoping stays: a member can still only see and request people
-- from their own event, which lives in directory_page, member_profile and the
-- recipient checks in this function.
--
-- Safe to re-run.

begin;

create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_p record;
  rec_p record;
  v_status public.request_status;
  rid uuid;
  free_share boolean := false;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_request', 10, 2);

  if p_recipient = me then
    raise exception 'cannot request yourself';
  end if;

  select p.id, p.package_tier, p.is_admin_managed, p.gender, p.contact_credits, p.event_id into me_p
  from public.profiles p where p.id = me;

  if me_p.is_admin_managed and not exists (
    select 1 from public.managed_shortlists ms
    where ms.managed_user_id = me and ms.candidate_id = p_recipient
  ) then
    raise exception 'not available';
  end if;

  select p.id, p.package_tier, p.is_admin_managed, p.is_complete, p.is_visible, p.status, p.role, p.gender, p.event_id
  into rec_p
  from public.profiles p where p.id = p_recipient;

  if rec_p.id is null
     or public.is_blocked(me, p_recipient)
     or not rec_p.is_complete
     or rec_p.status <> 'active'
     or rec_p.role <> 'member'
     or (not rec_p.is_visible and not (me_p.is_admin_managed and rec_p.is_admin_managed))
     or me_p.event_id is distinct from rec_p.event_id
  then
    raise exception 'not available';
  end if;

  if me_p.gender is null or rec_p.gender is null or me_p.gender = rec_p.gender then
    raise exception 'OPPOSITE_GENDER_REQUIRED'
      using errcode = 'P0001', hint = 'opposite_gender_only';
  end if;

  if public.package_tier_rank(me_p.package_tier) < public.package_tier_rank(rec_p.package_tier) then
    raise exception 'TIER_UPGRADE_REQUIRED:%', rec_p.package_tier
      using errcode = 'P0001', hint = 'upgrade_package';
  end if;

  if me_p.package_tier <> rec_p.package_tier then
    raise exception 'TIER_MISMATCH:%:%', me_p.package_tier, rec_p.package_tier
      using errcode = 'P0001', hint = 'same_tier_only';
  end if;

  if public.is_big_package_tier(me_p.package_tier) or me_p.is_admin_managed then
    raise exception 'BIG_PACKAGE_ADMIN_ONLY'
      using errcode = 'P0001', hint = 'admin_sends_requests';
  end if;

  if not public.member_has_answered_all_qa(me) then
    raise exception 'answer compatibility questions first';
  end if;

  if exists (
    select 1 from public.contact_requests
    where (sender_id = me and recipient_id = p_recipient)
       or (sender_id = p_recipient and recipient_id = me)
  ) then
    raise exception 'request already exists';
  end if;

  -- Free when the other member already offered to share voluntarily.
  select exists (
    select 1 from public.contact_shares s where s.from_id = p_recipient and s.to_id = me
  ) into free_share;

  -- Contact requests follow the normal package and credit rules for every
  -- member, event or main. The client removed the event-specific limit on 15 Dec.
  if not free_share and coalesce(me_p.contact_credits, 0) < 1 then
    raise exception 'no contact points' using errcode = 'P0001';
  end if;

  v_status := case
    when public.is_big_package_tier(rec_p.package_tier) then 'pending_admin'::public.request_status
    else 'pending'::public.request_status
  end;

  insert into public.contact_requests (sender_id, recipient_id, status, charged_from)
  values (
    me, p_recipient, v_status,
    case when free_share then 'free'::public.point_source else null end
  )
  returning id into rid;

  if free_share then
    insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.sent', p_recipient,
            jsonb_build_object('request_id', rid, 'charged_from', 'free', 'via', 'reciprocal_share'));
  else
    perform public.spend_contact_credit(me, rid);
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me,
      case when v_status::text = 'pending_admin' then 'contact_request.pending_admin' else 'contact_request.sent' end,
      p_recipient,
      jsonb_build_object(
        'request_id', rid,
        'sender_tier', me_p.package_tier,
        'recipient_tier', rec_p.package_tier
      )
    );
  end if;

  if rec_p.is_admin_managed then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me,
      'managed_account.request_alert',
      p_recipient,
      jsonb_build_object('request_id', rid, 'status', v_status, 'event', 'request_received')
    );
  end if;

  return rid;
end $$;
revoke execute on function public.send_contact_request(uuid) from public, anon;
grant execute on function public.send_contact_request(uuid) to authenticated, service_role;

-- ---------- 5. Event RPCs ----------

create or replace function public.event_by_slug(p_slug text)
returns table (
  id uuid, slug text, name text, city text, venue text, event_date date,
  time_label text, description text, contact_limit int, registration_open boolean,
  created_by uuid, created_at timestamptz, updated_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select
    e.id, e.slug, e.name, e.city, e.venue, e.event_date,
    e.time_label, e.description, e.contact_limit, e.registration_open,
    e.created_by, e.created_at, e.updated_at
  from public.zoujj_events e
  where e.slug = lower(btrim(coalesce(p_slug, '')))
  limit 1
$$;

revoke execute on function public.send_contact_request(uuid) from public, anon;
grant execute on function public.send_contact_request(uuid) to authenticated, service_role;

commit;
