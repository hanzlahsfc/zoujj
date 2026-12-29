-- Zoujj · M06 referrals: codes, mobile attribution, tiered rewards, admin oversight.
-- Ported from Shahzeb's PR #2 (014_referrals + 017_referrals_mobile) onto the current schema.
-- Difference vs the port: rewards credit profiles.contact_credits (the live spendable
-- balance from 028) instead of a parallel points table, and the guard is extended
-- (not replaced) to also protect referred_by_mobile and contact_credits.
-- Fully idempotent: safe to re-run.

-- ---------- 1. Profile columns ----------
alter table public.profiles
  add column if not exists referral_code text,
  add column if not exists referral_unlocked_contacts integer not null default 0,
  add column if not exists referred_by_mobile text;

-- ---------- 2. Referral code generator + backfill ----------
-- 8-char human-friendly code (no 0/O/1/I), collision-checked
create or replace function public.generate_referral_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into code from generate_series(1, 8);
    exit when not exists (select 1 from public.profiles p where p.referral_code = code);
  end loop;
  return code;
end $$;

update public.profiles set referral_code = public.generate_referral_code() where referral_code is null;

alter table public.profiles
  alter column referral_code set not null,
  alter column referral_code set default public.generate_referral_code();

do $$ begin
  alter table public.profiles add constraint profiles_referral_code_key unique (referral_code);
exception when duplicate_object then null; end $$;

-- ---------- 3. Referrals table ----------
create table if not exists public.referrals (
  id uuid primary key default uuid_generate_v4(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_id uuid not null references public.profiles(id) on delete cascade,
  via text not null default 'code' check (via in ('code', 'mobile', 'admin')),
  created_at timestamptz not null default now(),
  constraint referrals_referred_key unique (referred_id),
  constraint referrals_no_self check (referrer_id <> referred_id)
);
create index if not exists referrals_referrer_idx on public.referrals(referrer_id, created_at);

alter table public.referrals enable row level security;

drop policy if exists "referrals: own read" on public.referrals;
create policy "referrals: own read" on public.referrals for select
  using (auth.uid() = referrer_id or auth.uid() = referred_id);
-- no member write policies: attribution happens only via security-definer functions

-- ---------- 4. Pakistani mobile normalisation ----------
-- +92 300 1234567 / 0092... / 300... / 0300-1234567 -> 03001234567
create or replace function public.normalize_mobile(m text)
returns text language sql immutable set search_path = '' as $$
  select case
    when d is null or d = '' then null
    when d like '0092%' then '0' || substr(d, 5)
    when d like '92%' and length(d) = 12 then '0' || substr(d, 3)
    when d like '3%' and length(d) = 10 then '0' || d
    else d
  end
  from (select regexp_replace(coalesce(m, ''), '\D', '', 'g') d) x
$$;

create index if not exists profiles_mobile_norm_idx on public.profiles (public.normalize_mobile(mobile));

-- referrer lookup by mobile; ambiguous numbers (shared by >1 member) don't attribute
create or replace function public.referrer_by_mobile(m text)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when count(*) = 1 then min(p.id::text)::uuid end
  from public.profiles p
  where public.normalize_mobile(m) is not null
    and public.normalize_mobile(p.mobile) = public.normalize_mobile(m)
$$;
revoke execute on function public.referrer_by_mobile(text) from public, anon, authenticated;

-- ---------- 5. Reward tiers ----------
-- milestone thresholds (not additive): 3 invites -> 1 unlock, 5 -> 2, 10 -> 5
create or replace function public.referral_unlocks_earned(invites integer)
returns integer language sql immutable set search_path = '' as $$
  select case
    when invites >= 10 then 5
    when invites >= 5 then 2
    when invites >= 3 then 1
    else 0
  end
$$;

-- On each referral insert/delete, sync the referrer's earned count and move the
-- tier delta into the live spendable balance (contact_credits). Delta is measured
-- against the stored unlocks so multi-row statements stay correct (AFTER-row
-- triggers all see the end-of-statement count).
create or replace function public.apply_referral_reward()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ref uuid := coalesce(new.referrer_id, old.referrer_id);
  cnt integer;
begin
  perform set_config('zoujj.referral_reward', 'on', true);
  select count(*) into cnt from public.referrals r where r.referrer_id = ref;
  update public.profiles p
    set contact_credits = greatest(0, p.contact_credits + (public.referral_unlocks_earned(cnt) - p.referral_unlocked_contacts)),
        referral_unlocked_contacts = public.referral_unlocks_earned(cnt)
    where p.id = ref;
  perform set_config('zoujj.referral_reward', 'off', true);
  return null;
end $$;

drop trigger if exists referrals_apply_reward on public.referrals;
create trigger referrals_apply_reward
  after insert or delete on public.referrals
  for each row execute function public.apply_referral_reward();

-- ---------- 6. Signup attribution ----------
-- code (link/QR) wins; otherwise "Referred By (Mobile)" field
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ref_code text := upper(trim(new.raw_user_meta_data ->> 'referral_code'));
  ref_mobile text := left(trim(new.raw_user_meta_data ->> 'referred_by_mobile'), 20);
  ref_id uuid;
  how text := 'code';
begin
  insert into public.profiles (id, full_name, primary_photo_url, referred_by_mobile)
  values (new.id,
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'avatar_url',
          nullif(ref_mobile, ''));

  if ref_code is not null and ref_code <> '' then
    select p.id into ref_id from public.profiles p where p.referral_code = ref_code;
  end if;
  if ref_id is null and ref_mobile is not null and ref_mobile <> '' then
    ref_id := public.referrer_by_mobile(ref_mobile);
    how := 'mobile';
  end if;
  if ref_id is not null and ref_id <> new.id then
    insert into public.referrals (referrer_id, referred_id, via)
    values (ref_id, new.id, how)
    on conflict do nothing;
  end if;

  return new;
end $$;

-- ---------- 7. Post-signup claim by mobile (any member not yet referred) ----------
create or replace function public.claim_referral_mobile(m text)
returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); ref_id uuid;
begin
  if me is null then return 'not_authenticated'; end if;
  perform public.rate_limit_me('claim_referral', 5, 1);
  if exists (select 1 from public.referrals r where r.referred_id = me) then
    return 'already_referred';
  end if;

  ref_id := public.referrer_by_mobile(m);
  if ref_id is null then return 'not_found'; end if;
  if ref_id = me then return 'self_referral'; end if;

  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set referred_by_mobile = left(m, 20) where id = me;
  perform set_config('zoujj.trusted', 'off', true);

  insert into public.referrals (referrer_id, referred_id, via)
  values (ref_id, me, 'mobile')
  on conflict do nothing;

  return 'claimed';
end $$;
revoke execute on function public.claim_referral_mobile(text) from public, anon;
grant execute on function public.claim_referral_mobile(text) to authenticated;

-- code-based claim (OAuth signups: Google can't carry user_metadata through the
-- redirect, so the invite code travels in the callback URL/cookie instead)
create or replace function public.claim_referral_code(c text)
returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); ref_id uuid;
begin
  if me is null then return 'not_authenticated'; end if;
  perform public.rate_limit_me('claim_referral', 5, 1);
  if exists (select 1 from public.referrals r where r.referred_id = me) then
    return 'already_referred';
  end if;

  select p.id into ref_id from public.profiles p where p.referral_code = upper(trim(c));
  if ref_id is null then return 'not_found'; end if;
  if ref_id = me then return 'self_referral'; end if;

  insert into public.referrals (referrer_id, referred_id, via)
  values (ref_id, me, 'code')
  on conflict do nothing;

  return 'claimed';
end $$;
revoke execute on function public.claim_referral_code(text) from public, anon;
grant execute on function public.claim_referral_code(text) to authenticated;

-- ---------- 7b. UI helper: member not yet linked to a referrer ----------
create or replace function public.my_referral_claimable()
returns boolean language sql stable security invoker set search_path = '' as $$
  select not exists (select 1 from public.referrals r where r.referred_id = auth.uid())
$$;
grant execute on function public.my_referral_claimable() to authenticated;

-- ---------- 8. Guard: extend current version (038) ----------
-- adds referred_by_mobile to privileged columns and closes the contact_credits
-- self-update hole; reward trigger bypasses via zoujj.referral_reward.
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
    'referred_by_mobile', 'contact_credits'
  ] loop
    if (o -> k) is distinct from (n -> k) then
      raise exception 'cannot modify %', k;
    end if;
  end loop;

  foreach k in array array['referral_code', 'referral_unlocked_contacts', 'contact_points'] loop
    if (o -> k) is distinct from (n -> k) and current_setting('zoujj.referral_reward', true) is distinct from 'on' then
      raise exception 'cannot modify %', k;
    end if;
  end loop;

  return new;
end $$;

-- ---------- 9. Admin oversight ----------
create or replace function public.admin_referral_summary(p_limit int default 200)
returns table (
  id uuid, full_name text, email text, mobile text, referral_code text,
  invites bigint, unlocks_earned int, credits_left int, last_invite timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select p.id, p.full_name, u.email::text, p.mobile, p.referral_code, count(r.id),
         public.referral_unlocks_earned(count(r.id)::int),
         p.contact_credits,
         max(r.created_at)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.referrals r on r.referrer_id = p.id
  group by p.id, u.email
  having count(r.id) > 0 or p.referral_unlocked_contacts > 0
  order by count(r.id) desc, max(r.created_at) desc
  limit least(p_limit, 500);
end $$;

create or replace function public.admin_referrals(p_limit int default 200)
returns table (
  id uuid, referrer_id uuid, referrer_name text, referred_id uuid,
  referred_name text, referred_email text, via text, typed_mobile text, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select r.id, r.referrer_id, a.full_name, r.referred_id, b.full_name,
         u.email::text, r.via, b.referred_by_mobile, r.created_at
  from public.referrals r
  join public.profiles a on a.id = r.referrer_id
  join public.profiles b on b.id = r.referred_id
  join auth.users u on u.id = r.referred_id
  order by r.created_at desc
  limit least(p_limit, 500);
end $$;

-- members who typed a referrer mobile that matched nobody (or more than one)
create or replace function public.admin_unmatched_referrals()
returns table (
  id uuid, full_name text, email text, referred_by_mobile text, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select p.id, p.full_name, u.email::text, p.referred_by_mobile, p.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.referred_by_mobile is not null
    and not exists (select 1 from public.referrals r where r.referred_id = p.id)
  order by p.created_at desc
  limit 200;
end $$;

-- admin manual attribution (ambiguous/unmatched mobile)
create or replace function public.admin_attribute_referral(p_referred uuid, p_referrer uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_referred = p_referrer then raise exception 'self referral'; end if;
  insert into public.referrals (referrer_id, referred_id, via)
  values (p_referrer, p_referred, 'admin');
  perform public.admin_log(
    'admin.referral_attribute',
    p_referred,
    jsonb_build_object('referrer', p_referrer)
  );
end $$;

revoke execute on function public.admin_referral_summary(int) from public, anon, authenticated;
revoke execute on function public.admin_referrals(int) from public, anon, authenticated;
revoke execute on function public.admin_unmatched_referrals() from public, anon, authenticated;
revoke execute on function public.admin_attribute_referral(uuid, uuid) from public, anon, authenticated;

-- ---------- 10. Realtime ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'referrals'
  ) then
    alter publication supabase_realtime add table public.referrals;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;
