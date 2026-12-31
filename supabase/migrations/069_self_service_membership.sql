-- Zoujj V0.3.0: optional one-time self-service membership.
-- Big managed packages and existing privacy rules remain separate.

begin;

alter table public.profiles
  add column if not exists self_service_paid boolean not null default false;

alter table public.contact_requests
  add column if not exists self_service boolean not null default false;

alter table public.payment_transactions
  add column if not exists self_service_ack boolean not null default false;

-- This flag is payment-controlled and must not be writable through profile edits.
create or replace function public.guard_profile_privileged()
returns trigger language plpgsql as $$
declare
  k text;
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
begin
  if coalesce(new.is_admin_managed, false) then
    new.email_2fa := false;
  end if;

  if coalesce(auth.jwt() ->> 'role', '') = 'service_role'
     or current_setting('zoujj.trusted', true) = 'on'
     or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'UPDATE' and (coalesce(old.is_profile_locked, false) or coalesce(old.is_admin_managed, false)) then
    raise exception 'PROFILE_LOCKED: This profile is managed by the ZOUJJ team and cannot be edited.'
      using errcode = '42501';
  end if;

  foreach k in array array[
    'role', 'is_vip', 'status', 'suspended_reason',
    'package_tier', 'is_admin_managed', 'is_profile_locked',
    'referred_by_mobile', 'contact_credits', 'self_service_paid'
  ] loop
    if (o -> k) is distinct from (n -> k) then
      raise exception 'cannot modify %', k;
    end if;
  end loop;

  foreach k in array array['referral_code', 'referral_unlocked_contacts', 'contact_points'] loop
    if (o -> k) is distinct from (n -> k)
       and current_setting('zoujj.referral_reward', true) is distinct from 'on' then
      raise exception 'cannot modify %', k;
    end if;
  end loop;

  if (o -> 'event_id') is distinct from (n -> 'event_id') then
    if old.event_id is null and new.event_id is not null then
      if not public.event_registration_open(new.event_id) then
        raise exception 'event registration closed' using errcode = '42501';
      end if;
    else
      raise exception 'cannot modify %', 'event_id';
    end if;
  end if;

  return new;
end $$;

-- Retire only old self-service bundles from purchase; existing payment history and
-- already-earned contact credits are unchanged. The managed packages stay active.
update public.packages
set active = false
where type in ('diy_local', 'diy_intl')
  and label <> 'Self-Service';

insert into public.packages (type, label, price_pkr, contact_limit, validity_days, sort, active)
values ('diy_local', 'Self-Service', 1000, null, null, 1, true)
on conflict (type, label) do update set
  price_pkr = excluded.price_pkr,
  contact_limit = excluded.contact_limit,
  validity_days = excluded.validity_days,
  sort = excluded.sort,
  active = true;

drop function if exists public.submit_payment_request(smallint, text, text);
drop function if exists public.submit_payment_request(smallint, text, text, boolean);
create function public.submit_payment_request(
  p_package_id smallint,
  p_proof_path text,
  p_note text default null,
  p_self_service_ack boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  pk record;
  rid uuid;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('payment_submit', 5, 1);
  select * into pk from public.packages where id = p_package_id and active;
  if not found then raise exception 'package not found' using errcode = '22023'; end if;
  if pk.label = 'Self-Service'
     and exists (select 1 from public.profiles p where p.id = me and p.self_service_paid) then
    raise exception 'Self-Service is already active.' using errcode = '22023';
  end if;
  if exists (select 1 from public.payment_transactions where user_id = me and status = 'pending') then
    raise exception 'You already have a payment awaiting review.' using errcode = '22023';
  end if;
  if p_proof_path is null or not p_proof_path like me::text || '/%' then
    raise exception 'invalid proof' using errcode = '22023';
  end if;
  if pk.label = 'Self-Service' and not coalesce(p_self_service_ack, false) then
    raise exception 'Self-Service terms must be accepted.' using errcode = '22023';
  end if;

  insert into public.payment_transactions (user_id, package_id, proof_path, member_note, self_service_ack)
  values (me, p_package_id, p_proof_path, left(coalesce(p_note, ''), 200),
          (pk.label = 'Self-Service' and coalesce(p_self_service_ack, false)))
  returning id into rid;
  insert into public.events (user_id, event_type, target_id, meta)
  values (me, 'payment.submitted', rid, jsonb_build_object('package_id', p_package_id));
  return rid;
end $$;
revoke execute on function public.submit_payment_request(smallint, text, text, boolean) from public, anon;
grant execute on function public.submit_payment_request(smallint, text, text, boolean) to authenticated, service_role;

create or replace function public.enforce_contact_request_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  sp record;
  rp record;
begin
  select p.package_tier, p.is_admin_managed into sp
  from public.profiles p where p.id = new.sender_id;
  select p.package_tier, p.is_admin_managed into rp
  from public.profiles p where p.id = new.recipient_id;

  if sp.package_tier is null or rp.package_tier is null then
    raise exception 'not available' using errcode = 'P0001';
  end if;

  if new.self_service then
    if public.is_big_package_tier(sp.package_tier)
       or public.is_big_package_tier(rp.package_tier)
       or sp.is_admin_managed
       or rp.is_admin_managed then
      raise exception 'not available' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if public.package_tier_rank(sp.package_tier) < public.package_tier_rank(rp.package_tier) then
    raise exception 'TIER_UPGRADE_REQUIRED:%', rp.package_tier
      using errcode = 'P0001', hint = 'upgrade_package';
  end if;
  if sp.package_tier <> rp.package_tier then
    raise exception 'TIER_MISMATCH:%:%', sp.package_tier, rp.package_tier
      using errcode = 'P0001', hint = 'same_tier_only';
  end if;
  if public.is_big_package_tier(rp.package_tier)
     and new.status::text = 'pending'
     and current_setting('zoujj.admin_direct_deliver', true) is distinct from 'on' then
    new.status := 'pending_admin'::public.request_status;
  end if;
  return new;
end $$;

-- The one-time plan grants the entitlement, not expiring credits.
create or replace function public.admin_review_payment(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t record;
  pk record;
  v_new_tier public.package_tier;
  v_credits int;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into t from public.payment_transactions where id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if t.status <> 'pending' then raise exception 'already reviewed' using errcode = '22023'; end if;
  select * into pk from public.packages where id = t.package_id;

  update public.payment_transactions set
    status = case when p_approve then 'approved'::public.payment_status else 'rejected'::public.payment_status end,
    admin_note = left(coalesce(p_note, ''), 200),
    reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id;

  if p_approve then
    v_new_tier := public.package_to_tier(pk.type, pk.price_pkr);
    v_credits := coalesce(pk.contact_limit, 0);

    perform set_config('zoujj.trusted', 'on', true);
    update public.profiles set
      package_valid_until = case
        when pk.validity_days is null then package_valid_until
        else greatest(coalesce(package_valid_until, now()), now()) + make_interval(days => pk.validity_days)
      end,
      package_tier = case
        when public.package_tier_rank(package_tier) < public.package_tier_rank(v_new_tier) then v_new_tier
        else package_tier
      end,
      is_vip = (is_vip or v_new_tier = 'royal_100k'::public.package_tier),
      self_service_paid = (
        self_service_paid
        or (pk.type = 'diy_local'::public.package_type and pk.label = 'Self-Service' and pk.price_pkr = 1000)
      )
    where id = t.user_id;
    perform set_config('zoujj.trusted', 'off', true);

    if v_credits > 0 then
      perform public.adjust_contact_credits(
        t.user_id, v_credits, 'purchase'::public.point_source, 'purchase',
        null, t.id, jsonb_build_object('package_id', t.package_id, 'label', pk.label)
      );
    end if;
  end if;

  insert into public.events (user_id, event_type, target_id, meta)
  values (t.user_id, 'payment.' || case when p_approve then 'approved' else 'rejected' end, p_id,
          jsonb_build_object('package_id', t.package_id, 'price_pkr', pk.price_pkr, 'admin_note', p_note));
  perform public.admin_log('admin.payment_' || case when p_approve then 'approve' else 'reject' end,
    t.user_id, jsonb_build_object('transaction', p_id, 'package', pk.label, 'price_pkr', pk.price_pkr));
end $$;
revoke execute on function public.admin_review_payment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_payment(uuid, boolean, text) to authenticated, service_role;

-- A self-service connection shares the phone number only after the request is
-- accepted; all normal privacy checks (including block checks) remain in force.
create or replace function public.is_whatsapp_mutually_approved(a uuid, b uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if a is null or b is null then return false; end if;
  if a = b then return true; end if;
  if public.is_blocked(a, b) then return false; end if;

  return exists (
    select 1
    from public.contact_requests r
    where r.status = 'accepted'
      and ((r.sender_id = a and r.recipient_id = b) or (r.sender_id = b and r.recipient_id = a))
      and (
        r.self_service
        or exists (
          select 1
          from public.connection_decisions da
          join public.connection_decisions db
            on db.connection_id = da.connection_id
           and db.user_id = b
           and db.choice = 'exchange_whatsapp'
          where da.connection_id = r.id
            and da.user_id = a
            and da.choice = 'exchange_whatsapp'
        )
      )
  );
end $$;
revoke execute on function public.is_whatsapp_mutually_approved(uuid, uuid) from public, anon;
grant execute on function public.is_whatsapp_mutually_approved(uuid, uuid) to authenticated, service_role;

create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_p record;
  rec_p record;
  v_status public.request_status;
  rid uuid;
  free_share boolean := false;
  v_self_service boolean := false;
  v_sender_self_service boolean := false;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_request', 10, 2);

  if p_recipient = me then raise exception 'cannot request yourself'; end if;

  select p.id, p.package_tier, p.is_admin_managed, p.gender, p.contact_credits,
         p.event_id, p.self_service_paid
  into me_p
  from public.profiles p where p.id = me;

  if me_p.is_admin_managed and not exists (
    select 1 from public.managed_shortlists ms
    where ms.managed_user_id = me and ms.candidate_id = p_recipient
  ) then raise exception 'not available'; end if;

  select p.id, p.package_tier, p.is_admin_managed, p.is_complete, p.is_visible,
         p.status, p.role, p.gender, p.event_id, p.self_service_paid
  into rec_p
  from public.profiles p where p.id = p_recipient;

  if rec_p.id is null
     or public.is_blocked(me, p_recipient)
     or not rec_p.is_complete
     or rec_p.status <> 'active'
     or rec_p.role <> 'member'
     or (not rec_p.is_visible and not (me_p.is_admin_managed and rec_p.is_admin_managed))
     or me_p.event_id is distinct from rec_p.event_id
  then raise exception 'not available'; end if;

  if me_p.gender is null or rec_p.gender is null or me_p.gender = rec_p.gender then
    raise exception 'OPPOSITE_GENDER_REQUIRED'
      using errcode = 'P0001', hint = 'opposite_gender_only';
  end if;

  v_sender_self_service := coalesce(me_p.self_service_paid, false);
  v_self_service := v_sender_self_service or coalesce(rec_p.self_service_paid, false);

  if v_self_service then
    if public.is_big_package_tier(me_p.package_tier)
       or public.is_big_package_tier(rec_p.package_tier)
       or me_p.is_admin_managed
      or rec_p.is_admin_managed then
      raise exception 'not available';
    end if;
    if not v_sender_self_service and not public.member_has_answered_all_qa(me) then
      raise exception 'answer compatibility questions first';
    end if;
  else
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
  end if;

  if exists (
    select 1 from public.contact_requests
    where (sender_id = me and recipient_id = p_recipient)
       or (sender_id = p_recipient and recipient_id = me)
  ) then raise exception 'request already exists'; end if;

  select exists (
    select 1 from public.contact_shares s where s.from_id = p_recipient and s.to_id = me
  ) into free_share;

  if not v_sender_self_service and not free_share and coalesce(me_p.contact_credits, 0) < 1 then
    raise exception 'no contact points' using errcode = 'P0001';
  end if;

  v_status := case
    when public.is_big_package_tier(rec_p.package_tier) then 'pending_admin'::public.request_status
    else 'pending'::public.request_status
  end;

  insert into public.contact_requests (sender_id, recipient_id, status, charged_from, self_service)
  values (
    me, p_recipient, v_status,
    case when free_share then 'free'::public.point_source else null end,
    v_self_service
  )
  returning id into rid;

  if free_share then
    insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.sent', p_recipient,
            jsonb_build_object('request_id', rid, 'charged_from', 'free', 'via', 'reciprocal_share'));
  elsif v_sender_self_service then
    insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.sent', p_recipient,
            jsonb_build_object('request_id', rid, 'via', 'self_service'));
  else
    perform public.spend_contact_credit(me, rid);
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me,
      case when v_status::text = 'pending_admin' then 'contact_request.pending_admin' else 'contact_request.sent' end,
      p_recipient,
      jsonb_build_object('request_id', rid, 'sender_tier', me_p.package_tier, 'recipient_tier', rec_p.package_tier)
    );
  end if;

  if rec_p.is_admin_managed then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me, 'managed_account.request_alert', p_recipient,
      jsonb_build_object('request_id', rid, 'status', v_status, 'event', 'request_received')
    );
  end if;

  return rid;
end $$;
revoke execute on function public.send_contact_request(uuid) from public, anon;
grant execute on function public.send_contact_request(uuid) to authenticated, service_role;

create or replace function public.respond_contact_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
begin
  perform public.require_complete_profile();
  select * into r
  from public.contact_requests
  where id = p_request and recipient_id = me and status = 'pending'
  for update;
  if not found then raise exception 'request not found'; end if;

  if p_accept and not r.self_service and not public.member_has_answered_all_qa(me) then
    raise exception 'answer compatibility questions first';
  end if;

  update public.contact_requests
  set status = case when p_accept then 'accepted'::public.request_status else 'rejected'::public.request_status end,
      responded_at = now()
  where id = p_request;

  insert into public.events (user_id, event_type, target_id, meta)
  values (me, 'contact_request.' || case when p_accept then 'accepted' else 'rejected' end,
          p_request, jsonb_build_object('self_service', r.self_service));

  if exists (
    select 1 from public.profiles p
    where p.id in (r.sender_id, r.recipient_id) and p.is_admin_managed
  ) then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me, 'managed_account.request_alert', r.sender_id,
      jsonb_build_object('request_id', p_request, 'accepted', p_accept, 'event', 'request_responded')
    );
  end if;
end $$;
revoke execute on function public.respond_contact_request(uuid, boolean) from public, anon;
grant execute on function public.respond_contact_request(uuid, boolean) to authenticated, service_role;

drop function if exists public.my_contact_requests();
create function public.my_contact_requests()
returns table(
  id uuid, other_id uuid, display_name text, outgoing boolean,
  status public.request_status, created_at timestamptz, photo_key text, self_service boolean
)
language sql stable security definer set search_path = '' as $$
  select
    r.id,
    o.id,
    public.member_visible_name(o.full_name, false, r.status = 'accepted'),
    r.sender_id = auth.uid(),
    r.status,
    r.created_at,
    public.member_visible_primary_photo_url(o.id),
    r.self_service
  from public.contact_requests r
  join public.profiles o on o.id = case when r.sender_id = auth.uid() then r.recipient_id else r.sender_id end
  where (
      r.sender_id = auth.uid()
      or (r.recipient_id = auth.uid() and r.status::text not in ('pending_admin', 'admin_rejected'))
    )
    and not public.is_blocked(r.sender_id, r.recipient_id)
    and public.can_viewer_access_member(auth.uid(), o.id)
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.status = 'active' and me.is_complete)
  order by r.created_at desc
$$;
revoke execute on function public.my_contact_requests() from public, anon;
grant execute on function public.my_contact_requests() to authenticated, service_role;

commit;
