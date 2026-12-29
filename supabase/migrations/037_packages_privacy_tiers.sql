-- Zoujj · Milestone 09 (Part 1): Live package parity, first-initial name privacy,
-- same-tier request restriction, upgrade error code, and big-package admin queue.
-- Fully idempotent: safe to re-run.

-- ---------- 1. Enums ----------
do $$ begin
  create type public.package_tier as enum ('free', 'diy', 'gold_25k', 'platinum_50k', 'royal_100k');
exception when duplicate_object then null;
end $$;

alter type public.request_status add value if not exists 'pending_admin';
alter type public.request_status add value if not exists 'admin_rejected';

-- ---------- 2. Packages table parity with live https://zoujj.com/pricing ----------
alter table public.packages
  add column if not exists tagline text,
  add column if not exists advance_pkr int,
  add column if not exists remaining_pkr int,
  add column if not exists remaining_terms text,
  add column if not exists features jsonb;

-- Update managed packages in-place by price_pkr so payment_transactions.package_id FKs stay intact.
-- Drop unique(type,label) momentarily only if needed? No: 'Gold Package', 'Platinum Package', 'Royal Package'
-- do not collide with existing ('managed','Essential'), ('managed','Premium'), ('managed','VIP').
update public.packages set
  label = 'Gold Package',
  tagline = 'Quality Matches for You',
  advance_pkr = 10000,
  remaining_pkr = 15000,
  remaining_terms = 'Payable upon match confirmation (Rishta Tay Hone Par).',
  features = '["High-quality curated profile recommendations", "Basic consultation support"]'::jsonb,
  contact_limit = null,
  validity_days = null,
  sort = 7,
  active = true
where type = 'managed' and price_pkr = 25000;

insert into public.packages (
  type, label, price_pkr, contact_limit, validity_days, sort, active,
  tagline, advance_pkr, remaining_pkr, remaining_terms, features
)
select
  'managed', 'Gold Package', 25000, null, null, 7, true,
  'Quality Matches for You', 10000, 15000,
  'Payable upon match confirmation (Rishta Tay Hone Par).',
  '["High-quality curated profile recommendations", "Basic consultation support"]'::jsonb
where not exists (select 1 from public.packages where type = 'managed' and price_pkr = 25000);

update public.packages set
  label = 'Platinum Package',
  tagline = 'Priority Matching Service',
  advance_pkr = 20000,
  remaining_pkr = 30000,
  remaining_terms = 'Payable upon match confirmation (Rishta Tay Hone Par).',
  features = '["Priority profile search based on your preferences", "In-depth profile verification"]'::jsonb,
  contact_limit = null,
  validity_days = null,
  sort = 8,
  active = true
where type = 'managed' and price_pkr = 50000;

insert into public.packages (
  type, label, price_pkr, contact_limit, validity_days, sort, active,
  tagline, advance_pkr, remaining_pkr, remaining_terms, features
)
select
  'managed', 'Platinum Package', 50000, null, null, 8, true,
  'Priority Matching Service', 20000, 30000,
  'Payable upon match confirmation (Rishta Tay Hone Par).',
  '["Priority profile search based on your preferences", "In-depth profile verification"]'::jsonb
where not exists (select 1 from public.packages where type = 'managed' and price_pkr = 50000);

update public.packages set
  label = 'Royal Package',
  tagline = 'Exclusive VIP Matchmaking',
  advance_pkr = 30000,
  remaining_pkr = 70000,
  remaining_terms = 'Payable upon match confirmation (Rishta Tay Hone Par).',
  features = '["Dedicated personal matchmaker", "Individual attention", "Direct communication with prospective families", "End-to-end VIP support until the match is finalized"]'::jsonb,
  contact_limit = null,
  validity_days = null,
  sort = 9,
  active = true
where type = 'managed' and price_pkr = 100000;

insert into public.packages (
  type, label, price_pkr, contact_limit, validity_days, sort, active,
  tagline, advance_pkr, remaining_pkr, remaining_terms, features
)
select
  'managed', 'Royal Package', 100000, null, null, 9, true,
  'Exclusive VIP Matchmaking', 30000, 70000,
  'Payable upon match confirmation (Rishta Tay Hone Par).',
  '["Dedicated personal matchmaker", "Individual attention", "Direct communication with prospective families", "End-to-end VIP support until the match is finalized"]'::jsonb
where not exists (select 1 from public.packages where type = 'managed' and price_pkr = 100000);

-- ---------- 3. Profile columns + tier helpers ----------
alter table public.profiles
  add column if not exists package_tier public.package_tier not null default 'free',
  add column if not exists is_admin_managed boolean not null default false,
  add column if not exists is_profile_locked boolean not null default false;

create or replace function public.package_tier_rank(p_tier public.package_tier)
returns smallint language sql immutable set search_path = '' as $$
  select case p_tier
    when 'free' then 0::smallint
    when 'diy' then 1::smallint
    when 'gold_25k' then 2::smallint
    when 'platinum_50k' then 3::smallint
    when 'royal_100k' then 4::smallint
    else 0::smallint
  end
$$;

create or replace function public.is_big_package_tier(p_tier public.package_tier)
returns boolean language sql immutable set search_path = '' as $$
  select p_tier in ('gold_25k'::public.package_tier, 'platinum_50k'::public.package_tier, 'royal_100k'::public.package_tier)
$$;

create or replace function public.package_to_tier(p_type public.package_type, p_price_pkr int)
returns public.package_tier language sql immutable set search_path = '' as $$
  select case
    when p_type = 'managed' and p_price_pkr >= 100000 then 'royal_100k'::public.package_tier
    when p_type = 'managed' and p_price_pkr >= 50000 then 'platinum_50k'::public.package_tier
    when p_type = 'managed' and p_price_pkr >= 25000 then 'gold_25k'::public.package_tier
    when p_type in ('diy_local', 'diy_intl') then 'diy'::public.package_tier
    else 'free'::public.package_tier
  end
$$;

-- Backfill package_tier for any members with previously approved payment transactions
do $$
begin
  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles p
  set package_tier = best.tier
  from (
    select distinct on (t.user_id)
      t.user_id,
      public.package_to_tier(pk.type, pk.price_pkr) as tier
    from public.payment_transactions t
    join public.packages pk on pk.id = t.package_id
    where t.status = 'approved'
    order by t.user_id, public.package_tier_rank(public.package_to_tier(pk.type, pk.price_pkr)) desc, t.reviewed_at desc nulls last
  ) best
  where p.id = best.user_id
    and public.package_tier_rank(p.package_tier) < public.package_tier_rank(best.tier);
  perform set_config('zoujj.trusted', 'off', true);
end $$;

-- Update payment approval RPC so approving a package also upgrades profiles.package_tier
create or replace function public.admin_review_payment(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t record;
  pk record;
  v_new_tier public.package_tier;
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
    perform set_config('zoujj.trusted', 'on', true);
    update public.profiles set
      contact_credits = contact_credits + coalesce(pk.contact_limit, 0),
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
  end if;

  insert into public.events (user_id, event_type, target_id, meta)
  values (t.user_id, 'payment.' || case when p_approve then 'approved' else 'rejected' end, p_id,
          jsonb_build_object('package_id', t.package_id, 'price_pkr', pk.price_pkr, 'admin_note', p_note));
  perform public.admin_log('admin.payment_' || case when p_approve then 'approve' else 'reject' end,
    t.user_id, jsonb_build_object('transaction', p_id, 'package', pk.label, 'price_pkr', pk.price_pkr));
end $$;
revoke execute on function public.admin_review_payment(uuid, boolean, text) from public, anon;

-- ---------- 4. Name privacy: first-name initial + rest of name in full ----------
-- Examples:
--   "Ahmed Raza"      -> "M. Amjad"
--   "Kiran Fatima"        -> "K. Fatima"
--   "Ahmed Raza Khan" -> "M. Amjad Khan"
--   "Ayesha"              -> "Ayesha" (single-word name shows as-is)
--   "" / null             -> "Member"
create or replace function public.masked_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  with parts as (
    select regexp_split_to_array(nullif(btrim(coalesce(full_name, '')), ''), '\s+') p
  )
  select case
    when p is null then 'Member'
    when array_length(p, 1) <= 1 then p[1]
    else upper(left(p[1], 1)) || '. ' || array_to_string(p[2:array_length(p, 1)], ' ')
  end from parts
$$;

-- Fix my_blocks() which previously called first_name() (full name after 015)
create or replace function public.my_blocks()
returns table (blocked_id uuid, display_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.blocked_id, public.masked_name(p.full_name), b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc
$$;

-- ---------- 5. Contact requests RLS & table-level tier/queue guard ----------
drop policy if exists "requests: parties read" on public.contact_requests;
create policy "requests: parties read"
  on public.contact_requests for select to authenticated
  using (
    public.is_admin()
    or auth.uid() = sender_id
    or (
      auth.uid() = recipient_id
      and status::text not in ('pending_admin', 'admin_rejected')
    )
  );

create or replace function public.enforce_contact_request_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  sp_tier public.package_tier;
  rp_tier public.package_tier;
begin
  select p.package_tier into sp_tier from public.profiles p where p.id = new.sender_id;
  select p.package_tier into rp_tier from public.profiles p where p.id = new.recipient_id;

  if sp_tier is null or rp_tier is null then
    raise exception 'not available' using errcode = 'P0001';
  end if;

  if public.package_tier_rank(sp_tier) < public.package_tier_rank(rp_tier) then
    raise exception 'TIER_UPGRADE_REQUIRED:%', rp_tier
      using errcode = 'P0001', hint = 'upgrade_package';
  end if;

  if sp_tier <> rp_tier then
    raise exception 'TIER_MISMATCH:%:%', sp_tier, rp_tier
      using errcode = 'P0001', hint = 'same_tier_only';
  end if;

  if public.is_big_package_tier(rp_tier)
     and new.status::text = 'pending'
     and current_setting('zoujj.admin_direct_deliver', true) is distinct from 'on'
  then
    new.status := 'pending_admin'::public.request_status;
  end if;

  return new;
end $$;

drop trigger if exists enforce_contact_request_rules on public.contact_requests;
create trigger enforce_contact_request_rules
  before insert on public.contact_requests
  for each row execute function public.enforce_contact_request_rules();
