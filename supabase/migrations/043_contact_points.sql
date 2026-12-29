-- Zoujj · M07 Contact Points & Request System
-- Immutable point ledger on top of profiles.contact_credits (028/037/041).
-- Spend 1 credit per send (kept on reject). Free mutual share path. Admin oversight.
-- Fully idempotent: safe to re-run on the live DB. No destructive data changes.

-- ---------- 1. Types & columns ----------
do $$ begin
  create type public.point_source as enum ('purchase', 'referral', 'admin', 'free', 'opening');
exception when duplicate_object then null; end $$;

alter table public.contact_requests
  add column if not exists charged_from public.point_source;

-- ---------- 2. Immutable ledger ----------
create table if not exists public.point_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null,
  source public.point_source not null,
  reason text not null,
  request_id uuid references public.contact_requests(id) on delete set null,
  transaction_id uuid references public.payment_transactions(id) on delete set null,
  meta jsonb,
  created_at timestamptz not null default now(),
  constraint point_ledger_delta_nonzero check (delta <> 0),
  constraint point_ledger_reason_len check (char_length(reason) between 1 and 80)
);
create index if not exists point_ledger_user_idx
  on public.point_ledger(user_id, created_at desc);
create index if not exists point_ledger_request_idx
  on public.point_ledger(request_id) where request_id is not null;

alter table public.point_ledger enable row level security;
alter table public.point_ledger force row level security;

drop policy if exists "ledger: own/admin read" on public.point_ledger;
create policy "ledger: own/admin read" on public.point_ledger for select to authenticated
  using (auth.uid() = user_id or public.is_admin());
-- No insert/update/delete policies for members: only SECURITY DEFINER writers.

revoke all on table public.point_ledger from public, anon, authenticated;
grant select on table public.point_ledger to authenticated;
grant all on table public.point_ledger to service_role;

-- ---------- 3. Free mutual exchange offers ----------
create table if not exists public.contact_shares (
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  constraint contact_shares_no_self check (from_id <> to_id)
);
create index if not exists contact_shares_to_idx on public.contact_shares(to_id, created_at desc);

alter table public.contact_shares enable row level security;
alter table public.contact_shares force row level security;

drop policy if exists "shares: parties read" on public.contact_shares;
create policy "shares: parties read" on public.contact_shares for select to authenticated
  using (auth.uid() in (from_id, to_id) or public.is_admin());

revoke all on table public.contact_shares from public, anon, authenticated;
grant select on table public.contact_shares to authenticated;
grant all on table public.contact_shares to service_role;

-- ---------- 4. Core credit adjuster (only path that mutates contact_credits + ledger) ----------
-- Internal: revoke from authenticated. Callers are other security-definer RPCs.
create or replace function public.adjust_contact_credits(
  p_user uuid,
  p_delta integer,
  p_source public.point_source,
  p_reason text,
  p_request uuid default null,
  p_transaction uuid default null,
  p_meta jsonb default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  bal integer;
begin
  if p_user is null then raise exception 'user required' using errcode = '22023'; end if;
  if p_delta = 0 then raise exception 'delta must be non-zero' using errcode = '22023'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'reason required' using errcode = '22023'; end if;

  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles
    set contact_credits = contact_credits + p_delta
    where id = p_user
    returning contact_credits into bal;
  perform set_config('zoujj.trusted', 'off', true);

  if bal is null then raise exception 'profile not found' using errcode = 'P0002'; end if;
  if bal < 0 then
    raise exception 'no contact points' using errcode = 'P0001';
  end if;

  insert into public.point_ledger (user_id, delta, source, reason, request_id, transaction_id, meta)
  values (p_user, p_delta, p_source, left(btrim(p_reason), 80), p_request, p_transaction, p_meta);

  return bal;
end $$;
revoke execute on function public.adjust_contact_credits(uuid, integer, public.point_source, text, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.adjust_contact_credits(uuid, integer, public.point_source, text, uuid, uuid, jsonb)
  to service_role;

-- Spend 1 credit for a contact request. Attributes referral vs purchase heuristically:
-- if lifetime referral unlocks exceed lifetime referral spends, treat as referral.
create or replace function public.spend_contact_credit(p_user uuid, p_request uuid)
returns public.point_source
language plpgsql security definer set search_path = '' as $$
declare
  src public.point_source;
  unlocked integer;
  referral_spent integer;
begin
  select coalesce(p.referral_unlocked_contacts, 0) into unlocked
  from public.profiles p where p.id = p_user for update;

  select coalesce(count(*), 0)::int into referral_spent
  from public.point_ledger l
  where l.user_id = p_user
    and l.source = 'referral'::public.point_source
    and l.reason = 'contact_request'
    and l.delta < 0;

  if unlocked > referral_spent then
    src := 'referral'::public.point_source;
  else
    src := 'purchase'::public.point_source;
  end if;

  perform public.adjust_contact_credits(p_user, -1, src, 'contact_request', p_request, null, null);
  update public.contact_requests set charged_from = src where id = p_request;
  return src;
end $$;
revoke execute on function public.spend_contact_credit(uuid, uuid) from public, anon, authenticated;
grant execute on function public.spend_contact_credit(uuid, uuid) to service_role;

-- ---------- 5. Member counter: "N used, M left" ----------
create or replace function public.my_points()
returns table (
  purchased integer,
  referral integer,
  total integer,
  used integer,
  earned integer
)
language sql stable security definer set search_path = '' as $$
  select
    greatest(0, coalesce(p.contact_credits, 0)
      - greatest(0, coalesce(p.referral_unlocked_contacts, 0) - coalesce(ref_spent.n, 0)))::int
      as purchased,
    greatest(0, coalesce(p.referral_unlocked_contacts, 0) - coalesce(ref_spent.n, 0))::int
      as referral,
    coalesce(p.contact_credits, 0)::int as total,
    coalesce(used.n, 0)::int as used,
    coalesce(earned.n, 0)::int as earned
  from public.profiles p
  left join lateral (
    select count(*)::int as n
    from public.point_ledger l
    where l.user_id = p.id and l.reason = 'contact_request' and l.delta < 0
  ) used on true
  left join lateral (
    select coalesce(sum(l.delta), 0)::int as n
    from public.point_ledger l
    where l.user_id = p.id and l.delta > 0 and l.reason <> 'opening_balance'
  ) earned on true
  left join lateral (
    select count(*)::int as n
    from public.point_ledger l
    where l.user_id = p.id
      and l.source = 'referral'::public.point_source
      and l.reason = 'contact_request'
      and l.delta < 0
  ) ref_spent on true
  where p.id = auth.uid()
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated, service_role;

-- ---------- 6. Wire purchase credits into the ledger ----------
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
      is_vip = (is_vip or v_new_tier = 'royal_100k'::public.package_tier)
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

-- ---------- 7. Wire referral unlocks into the ledger ----------
create or replace function public.apply_referral_reward()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ref uuid := coalesce(new.referrer_id, old.referrer_id);
  cnt integer;
  old_unlocks integer;
  new_unlocks integer;
  delta integer;
begin
  select count(*) into cnt from public.referrals r where r.referrer_id = ref;
  select p.referral_unlocked_contacts into old_unlocks from public.profiles p where p.id = ref;
  new_unlocks := public.referral_unlocks_earned(cnt);
  delta := new_unlocks - coalesce(old_unlocks, 0);

  perform set_config('zoujj.referral_reward', 'on', true);
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles p
    set referral_unlocked_contacts = new_unlocks
    where p.id = ref;
  perform set_config('zoujj.trusted', 'off', true);
  perform set_config('zoujj.referral_reward', 'off', true);

  if delta > 0 then
    perform public.adjust_contact_credits(
      ref, delta, 'referral'::public.point_source, 'referral_reward',
      null, null, jsonb_build_object('invites', cnt, 'unlocks', new_unlocks)
    );
  elsif delta < 0 then
    -- Referral removed: claw back only what is still available (never go negative).
    declare
      claw integer;
    begin
      select least(abs(delta), p.contact_credits) into claw from public.profiles p where p.id = ref;
      if claw > 0 then
        perform public.adjust_contact_credits(
          ref, -claw, 'referral'::public.point_source, 'referral_clawback',
          null, null, jsonb_build_object('invites', cnt, 'unlocks', new_unlocks)
        );
      end if;
    end;
  end if;

  return null;
end $$;

drop trigger if exists referrals_apply_reward on public.referrals;
create trigger referrals_apply_reward
  after insert or delete on public.referrals
  for each row execute function public.apply_referral_reward();

-- ---------- 8. Paid send (1 point, kept whether accepted or rejected) ----------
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

  select p.id, p.package_tier, p.is_admin_managed, p.gender, p.contact_credits into me_p
  from public.profiles p where p.id = me;

  if me_p.is_admin_managed and not exists (
    select 1 from public.managed_shortlists ms
    where ms.managed_user_id = me and ms.candidate_id = p_recipient
  ) then
    raise exception 'not available';
  end if;

  select p.id, p.package_tier, p.is_admin_managed, p.is_complete, p.is_visible, p.status, p.role, p.gender
  into rec_p
  from public.profiles p where p.id = p_recipient;

  if rec_p.id is null
     or public.is_blocked(me, p_recipient)
     or not rec_p.is_complete
     or rec_p.status <> 'active'
     or rec_p.role <> 'member'
     or (not rec_p.is_visible and not (me_p.is_admin_managed and rec_p.is_admin_managed))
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

-- Admin-created requests are free (managed / big-package service).
create or replace function public.admin_create_contact_request(
  p_sender uuid,
  p_recipient uuid,
  p_deliver_now boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sp record;
  rp record;
  v_status public.request_status;
  rid uuid;
begin
  perform public.assert_admin();
  if p_sender is null or p_recipient is null or p_sender = p_recipient then
    raise exception 'Sender and recipient must be two different members.' using errcode = '22023';
  end if;

  select p.id, p.full_name, p.package_tier, p.is_admin_managed, p.is_complete, p.status, p.role, p.gender
  into sp from public.profiles p where p.id = p_sender;

  select p.id, p.full_name, p.package_tier, p.is_admin_managed, p.is_complete, p.status, p.role, p.gender
  into rp from public.profiles p where p.id = p_recipient;

  if sp.id is null or rp.id is null or sp.role <> 'member' or rp.role <> 'member' then
    raise exception 'Both accounts must be valid members.' using errcode = '22023';
  end if;
  if sp.status <> 'active' or rp.status <> 'active' or not sp.is_complete or not rp.is_complete then
    raise exception 'Both members must have active, complete profiles.' using errcode = '22023';
  end if;
  if public.is_blocked(p_sender, p_recipient) then
    raise exception 'Cannot create a request between blocked members.' using errcode = '22023';
  end if;
  if sp.gender is null or rp.gender is null or sp.gender = rp.gender then
    raise exception 'Requests must be between opposite genders (groom ↔ bride).' using errcode = '22023';
  end if;
  if not (public.is_big_package_tier(sp.package_tier) or sp.is_admin_managed) then
    raise exception 'Admin-initiated requests are for big-package (25k/50k/100k) or admin-managed members.' using errcode = '22023';
  end if;
  if sp.package_tier <> rp.package_tier then
    raise exception 'Cross-tier requests are not allowed (% -> %): both members must be on the same package tier.',
      sp.package_tier, rp.package_tier using errcode = '22023';
  end if;
  if not public.member_has_answered_all_qa(p_sender) then
    raise exception 'Sender must answer all compatibility questions before a request can be created on their behalf.'
      using errcode = '22023';
  end if;
  if exists (
    select 1 from public.contact_requests
    where (sender_id = p_sender and recipient_id = p_recipient)
       or (sender_id = p_recipient and recipient_id = p_sender)
  ) then
    raise exception 'A request already exists between these two members.' using errcode = '22023';
  end if;

  if public.is_big_package_tier(rp.package_tier) and not coalesce(p_deliver_now, false) then
    v_status := 'pending_admin'::public.request_status;
  else
    v_status := 'pending'::public.request_status;
    perform set_config('zoujj.admin_direct_deliver', 'on', true);
  end if;

  insert into public.contact_requests (sender_id, recipient_id, status, charged_from)
  values (p_sender, p_recipient, v_status, 'free'::public.point_source)
  returning id into rid;

  perform set_config('zoujj.admin_direct_deliver', 'off', true);

  perform public.admin_log(
    'admin.create_request',
    p_sender,
    jsonb_build_object('request_id', rid, 'recipient_id', p_recipient, 'tier', sp.package_tier, 'status', v_status, 'charged_from', 'free')
  );

  if sp.is_admin_managed or rp.is_admin_managed then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      auth.uid(),
      'managed_account.request_alert',
      case when rp.is_admin_managed then p_recipient else p_sender end,
      jsonb_build_object('request_id', rid, 'sender_id', p_sender, 'recipient_id', p_recipient, 'status', v_status)
    );
  end if;

  return rid;
end $$;
revoke execute on function public.admin_create_contact_request(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_create_contact_request(uuid, uuid, boolean) to authenticated, service_role;

-- ---------- 9. Free mutual exchange ----------
create or replace function public.offer_contact_share(p_other uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_p record;
  other_p record;
  existing record;
  rid uuid;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_share', 10, 2);

  if p_other is null or p_other = me then raise exception 'not available'; end if;

  select p.id, p.package_tier, p.is_admin_managed, p.gender into me_p
  from public.profiles p where p.id = me;
  select p.id, p.package_tier, p.is_admin_managed, p.is_complete, p.is_visible, p.status, p.role, p.gender
  into other_p from public.profiles p where p.id = p_other;

  if other_p.id is null
     or public.is_blocked(me, p_other)
     or not other_p.is_complete
     or other_p.status <> 'active'
     or other_p.role <> 'member'
     or not other_p.is_visible
  then
    raise exception 'not available';
  end if;

  if me_p.gender is null or other_p.gender is null or me_p.gender = other_p.gender then
    raise exception 'OPPOSITE_GENDER_REQUIRED' using errcode = 'P0001';
  end if;

  if public.is_big_package_tier(me_p.package_tier) or me_p.is_admin_managed then
    raise exception 'BIG_PACKAGE_ADMIN_ONLY' using errcode = 'P0001';
  end if;

  if not public.member_has_answered_all_qa(me) then
    raise exception 'answer compatibility questions first';
  end if;

  insert into public.contact_shares (from_id, to_id) values (me, p_other) on conflict do nothing;
  insert into public.events (user_id, event_type, target_id)
    values (me, 'contact_share.offered', p_other);

  if not exists (select 1 from public.contact_shares where from_id = p_other and to_id = me) then
    return 'offered';
  end if;

  -- Both opted in → connect at no charge.
  select * into existing from public.contact_requests
    where (sender_id = me and recipient_id = p_other)
       or (sender_id = p_other and recipient_id = me)
    limit 1;

  if existing.id is null then
    insert into public.contact_requests (sender_id, recipient_id, status, responded_at, charged_from)
      values (p_other, me, 'accepted'::public.request_status, now(), 'free'::public.point_source)
      returning id into rid;
  elsif existing.status::text not in ('accepted', 'closed') then
    update public.contact_requests
      set status = 'accepted'::public.request_status,
          responded_at = now(),
          charged_from = coalesce(charged_from, 'free'::public.point_source)
      where id = existing.id;
    rid := existing.id;
  else
    rid := existing.id;
  end if;

  insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_share.mutual', p_other, jsonb_build_object('request_id', rid));
  return 'connected';
end $$;
revoke execute on function public.offer_contact_share(uuid) from public, anon;
grant execute on function public.offer_contact_share(uuid) to authenticated, service_role;

create or replace function public.withdraw_contact_share(p_other uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.contact_shares where from_id = auth.uid() and to_id = p_other
$$;
revoke execute on function public.withdraw_contact_share(uuid) from public, anon;
grant execute on function public.withdraw_contact_share(uuid) to authenticated, service_role;

create or replace function public.contact_share_state(p_other uuid)
returns table (i_offered boolean, they_offered boolean)
language sql stable security definer set search_path = '' as $$
  select
    exists (select 1 from public.contact_shares where from_id = auth.uid() and to_id = p_other),
    exists (select 1 from public.contact_shares where from_id = p_other and to_id = auth.uid())
$$;
revoke execute on function public.contact_share_state(uuid) from public, anon;
grant execute on function public.contact_share_state(uuid) to authenticated, service_role;

-- ---------- 10. Name reveal after accept (server-side) ----------
-- Single policy switch for post-accept name privacy.
-- true  = M07: reveal full name once connected (current)
-- false = M09: keep first-initial masking even after accept
-- Flip only this function; member_profile / my_contact_requests /
-- get_connection_matchmaking all read it via member_visible_name().
create or replace function public.reveal_full_name_when_connected()
returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select true
$$;
revoke execute on function public.reveal_full_name_when_connected() from public, anon;
grant execute on function public.reveal_full_name_when_connected() to authenticated, service_role;

create or replace function public.member_visible_name(
  p_full_name text,
  p_is_self boolean,
  p_connected boolean
) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case
    when p_is_self then p_full_name
    when p_connected and public.reveal_full_name_when_connected() then p_full_name
    else public.masked_name(p_full_name)
  end
$$;
revoke execute on function public.member_visible_name(text, boolean, boolean) from public, anon;
grant execute on function public.member_visible_name(text, boolean, boolean) to authenticated, service_role;

create or replace function public.member_profile(p_id uuid)
returns table(
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender public.gender_type,
  religion text, sect text, marital_status text, height_cm smallint,
  education text, profession text, comments text, bio text,
  photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status public.request_status, request_outgoing boolean,
  package_tier public.package_tier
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
    p.package_tier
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

create or replace function public.my_contact_requests()
returns table(
  id uuid, other_id uuid, display_name text, outgoing boolean,
  status public.request_status, created_at timestamptz, photo_key text
) language sql stable security definer set search_path = '' as $$
  select
    r.id,
    o.id,
    public.member_visible_name(o.full_name, false, r.status = 'accepted'),
    r.sender_id = auth.uid(),
    r.status,
    r.created_at,
    public.member_visible_primary_photo_url(o.id)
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

-- Reveal full name in post-acceptance Q&A panel
create or replace function public.get_connection_matchmaking(p_connection_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  other_user uuid;
  me_p record;
  other_p record;
  my_qs jsonb;
  their_qs jsonb;
  their_total int;
  their_answered int;
  my_done boolean;
  their_done boolean;
  my_c public.connection_decision_choice;
  their_c public.connection_decision_choice;
  mutual_wa boolean;
begin
  perform public.require_complete_profile();

  select cr.* into r
  from public.contact_requests cr
  where cr.id = p_connection_id
    and (cr.sender_id = me or cr.recipient_id = me);

  if not found then
    raise exception 'connection not found' using errcode = '42501';
  end if;

  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  other_user := case when r.sender_id = me then r.recipient_id else r.sender_id end;
  if not public.can_viewer_access_member(me, other_user) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  select p.id, p.full_name, p.gender, p.mobile, p.is_admin_managed into me_p from public.profiles p where p.id = me;
  select p.id, p.full_name, p.gender, p.mobile, p.is_admin_managed into other_p from public.profiles p where p.id = other_user;

  if r.status::text = 'closed' then
    return jsonb_build_object(
      'connection_id', r.id,
      'status', 'closed',
      'viewer_is_sender', (r.sender_id = me),
      'other_id', other_user,
      'other_name', public.masked_name(other_p.full_name),
      'my_gender', me_p.gender,
      'other_gender', other_p.gender,
      'my_questions', '[]'::jsonb,
      'their_questions', '[]'::jsonb,
      'their_total_questions', 0,
      'their_answered_count', 0,
      'my_answered_all', false,
      'their_answered_all', false,
      'both_answered', false,
      'my_choice', null,
      'their_choice', null,
      'mutual_whatsapp', false,
      'other_whatsapp', null,
      'my_whatsapp', null
    );
  end if;

  if r.status <> 'accepted' then
    raise exception 'connection not accepted' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_en', q.question_en,
        'question_ur', q.question_ur,
        'options', q.options,
        'sort', q.sort,
        'answer_index', a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into my_qs
  from public.qa_questions q
  left join public.qa_answers a on a.question_id = q.id and a.user_id = me
  where q.active and q.target_gender = me_p.gender;

  select count(*)::int into their_total
  from public.qa_questions q
  where q.active and q.target_gender = other_p.gender;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_en', q.question_en,
        'question_ur', q.question_ur,
        'options', q.options,
        'sort', q.sort,
        'answer_index', a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into their_qs
  from public.qa_questions q
  join public.qa_answers a on a.question_id = q.id and a.user_id = other_user
  where q.active
    and q.target_gender = other_p.gender
    and a.answer_index >= 0
    and a.answer_index < jsonb_array_length(q.options);

  their_answered := jsonb_array_length(their_qs);
  my_done := public.member_has_answered_all_qa(me);
  their_done := public.member_has_answered_all_qa(other_user);

  select cd.choice into my_c
  from public.connection_decisions cd
  where cd.connection_id = p_connection_id and cd.user_id = me;

  select cd.choice into their_c
  from public.connection_decisions cd
  where cd.connection_id = p_connection_id and cd.user_id = other_user;

  mutual_wa := (my_c = 'exchange_whatsapp' and their_c = 'exchange_whatsapp');

  return jsonb_build_object(
    'connection_id', r.id,
    'status', r.status::text,
    'viewer_is_sender', (r.sender_id = me),
    'other_id', other_user,
    'other_name', public.member_visible_name(other_p.full_name, false, true),
    'my_gender', me_p.gender,
    'other_gender', other_p.gender,
    'my_questions', my_qs,
    'their_questions', their_qs,
    'their_total_questions', their_total,
    'their_answered_count', their_answered,
    'my_answered_all', my_done,
    'their_answered_all', their_done,
    'both_answered', (my_done and their_done),
    'my_choice', my_c,
    'their_choice', case when mutual_wa then 'exchange_whatsapp' else null end,
    'mutual_whatsapp', mutual_wa,
    'other_whatsapp', case when mutual_wa and not other_p.is_admin_managed then other_p.mobile else null end,
    'my_whatsapp', case when mutual_wa and not me_p.is_admin_managed then me_p.mobile else null end
  );
end $$;
revoke execute on function public.get_connection_matchmaking(uuid) from public, anon;
grant execute on function public.get_connection_matchmaking(uuid) to authenticated, service_role;

-- ---------- 11. Admin oversight ----------
drop function if exists public.admin_list_requests(uuid, public.request_status);
create or replace function public.admin_list_requests(
  p_user uuid default null,
  p_status public.request_status default null
) returns table(
  id uuid,
  sender_id uuid,
  sender_name text,
  sender_tier public.package_tier,
  sender_managed boolean,
  recipient_id uuid,
  recipient_name text,
  recipient_tier public.package_tier,
  recipient_managed boolean,
  status public.request_status,
  charged_from public.point_source,
  created_at timestamptz,
  responded_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select
      cr.id,
      cr.sender_id, sp.full_name, sp.package_tier, sp.is_admin_managed,
      cr.recipient_id, rp.full_name, rp.package_tier, rp.is_admin_managed,
      cr.status, cr.charged_from, cr.created_at, cr.responded_at
    from public.contact_requests cr
    join public.profiles sp on sp.id = cr.sender_id
    join public.profiles rp on rp.id = cr.recipient_id
    where (p_user is null or cr.sender_id = p_user or cr.recipient_id = p_user)
      and (p_status is null or cr.status = p_status)
    order by
      case when cr.status::text = 'pending_admin' then 0 else 1 end,
      cr.created_at desc
    limit 500;
end $$;
revoke execute on function public.admin_list_requests(uuid, public.request_status) from public, anon;
grant execute on function public.admin_list_requests(uuid, public.request_status) to authenticated, service_role;

create or replace function public.admin_point_usage(p_limit int default 100)
returns table (
  id uuid,
  full_name text,
  email text,
  credits_left integer,
  referral_unlocks integer,
  earned bigint,
  used bigint,
  last_used timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select
      p.id,
      p.full_name,
      u.email::text,
      p.contact_credits,
      p.referral_unlocked_contacts,
      coalesce(sum(l.delta) filter (where l.delta > 0 and l.reason <> 'opening_balance'), 0),
      coalesce(-sum(l.delta) filter (where l.reason = 'contact_request'), 0),
      max(l.created_at) filter (where l.reason = 'contact_request')
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.point_ledger l on l.user_id = p.id
    group by p.id, u.email
    having count(l.id) > 0 or p.contact_credits > 0 or p.referral_unlocked_contacts > 0
    order by max(l.created_at) desc nulls last
    limit least(coalesce(p_limit, 100), 500);
end $$;
revoke execute on function public.admin_point_usage(int) from public, anon;
grant execute on function public.admin_point_usage(int) to authenticated, service_role;

create or replace function public.admin_member_ledger(p_user uuid, p_limit int default 100)
returns table (
  id bigint,
  delta integer,
  source public.point_source,
  reason text,
  request_id uuid,
  transaction_id uuid,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select l.id, l.delta, l.source, l.reason, l.request_id, l.transaction_id, l.created_at
    from public.point_ledger l
    where l.user_id = p_user
    order by l.created_at desc, l.id desc
    limit least(coalesce(p_limit, 100), 500);
end $$;
revoke execute on function public.admin_member_ledger(uuid, int) from public, anon;
grant execute on function public.admin_member_ledger(uuid, int) to authenticated, service_role;

create or replace function public.admin_grant_points(p_user uuid, p_points int, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_points is null or p_points < 1 or p_points > 100 then
    raise exception 'points must be 1–100' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and role = 'member') then
    raise exception 'member not found' using errcode = 'P0002';
  end if;
  perform public.adjust_contact_credits(
    p_user, p_points, 'admin'::public.point_source, 'admin_adjust',
    null, null, jsonb_build_object('note', left(coalesce(p_note, ''), 200))
  );
  perform public.admin_log(
    'admin.grant_points', p_user,
    jsonb_build_object('points', p_points, 'note', left(coalesce(p_note, ''), 200))
  );
end $$;
revoke execute on function public.admin_grant_points(uuid, int, text) from public, anon;
grant execute on function public.admin_grant_points(uuid, int, text) to authenticated, service_role;

-- ---------- 12. Opening-balance backfill (idempotent) ----------
-- Snapshot current contact_credits ONLY for members who have never had any
-- ledger activity. Skipping "any ledger row" (not just opening_balance) is
-- required: after real purchases/spends/grants, re-running 043 must not insert
-- a second opening row that would make sum(ledger) diverge from contact_credits.
create or replace function public.backfill_point_ledger_opening_balances()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  insert into public.point_ledger (user_id, delta, source, reason, meta)
  select
    p.id,
    p.contact_credits,
    'opening'::public.point_source,
    'opening_balance',
    jsonb_build_object('note', 'M07 backfill of live contact_credits')
  from public.profiles p
  where p.contact_credits > 0
    and not exists (
      select 1 from public.point_ledger l where l.user_id = p.id
    );
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.backfill_point_ledger_opening_balances() from public, anon, authenticated;
grant execute on function public.backfill_point_ledger_opening_balances() to service_role;

select public.backfill_point_ledger_opening_balances();
