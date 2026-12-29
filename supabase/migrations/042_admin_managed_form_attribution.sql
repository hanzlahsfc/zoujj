-- Zoujj · Admin-managed form attribution + admin staff identity + admin photo storage.
-- Fully idempotent. (041 is referrals; this is the next migration.)
--
-- 1. admin_identities: display name, unique staff code (ZJ-ADM-0001), mobile — admin-only RLS.
-- 2. managed_profile_attribution: which admin created / last edited a managed profile — admin-only.
-- 3. Storage: admins may upload into another member's photos folder (non-exempt only).
-- 4. Helpers / RPCs for identity upsert, attribution, and paid-tier gate for managed creation.
-- 5. admin_user_detail / admin_users expose creator staff info to admins only.

-- ---------- 1. Admin identities ----------
create sequence if not exists public.admin_staff_code_seq;

create table if not exists public.admin_identities (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null,
  staff_code text not null,
  mobile text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_identities_display_name_len check (
    char_length(btrim(display_name)) between 2 and 80
  ),
  constraint admin_identities_staff_code_fmt check (
    staff_code ~ '^ZJ-ADM-[0-9]{4,}$'
  ),
  constraint admin_identities_mobile_fmt check (
    mobile is null or mobile ~ '^(03[0-9]{9}|\+92[0-9]{10}|\+[0-9]{10,14})$'
  )
);

create unique index if not exists admin_identities_staff_code_uidx
  on public.admin_identities (staff_code);

alter table public.admin_identities enable row level security;
alter table public.admin_identities force row level security;

drop policy if exists "admin_identities: admin read" on public.admin_identities;
create policy "admin_identities: admin read"
  on public.admin_identities for select to authenticated
  using (public.is_admin());

drop policy if exists "admin_identities: admin write own" on public.admin_identities;
create policy "admin_identities: admin write own"
  on public.admin_identities for all to authenticated
  using (public.is_admin() and user_id = auth.uid())
  with check (public.is_admin() and user_id = auth.uid());

-- Staff-code changes for other admins go only through admin_set_staff_code() (SECURITY DEFINER).
-- Direct table updates are own-row only (name/mobile via admin write own / admin_update_my_identity).
drop policy if exists "admin_identities: admin update any" on public.admin_identities;

revoke all on table public.admin_identities from public, anon;
grant select, insert, update on table public.admin_identities to authenticated, service_role;
grant usage, select on sequence public.admin_staff_code_seq to authenticated, service_role;

create or replace function public.next_admin_staff_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  n bigint;
begin
  -- Defense in depth: even if EXECUTE is re-granted, non-admins cannot burn codes.
  -- Trusted/service_role bypass keeps SECURITY DEFINER callers + migration seeds working.
  if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
     and current_setting('zoujj.trusted', true) is distinct from 'on' then
    perform public.assert_admin();
  end if;

  n := nextval('public.admin_staff_code_seq');
  return 'ZJ-ADM-' || lpad(n::text, 4, '0');
end $$;

-- Members must not call this via PostgREST (burns the sequence). DEFINER callers still work.
revoke execute on function public.next_admin_staff_code() from public, anon, authenticated;
grant execute on function public.next_admin_staff_code() to service_role;

-- Ensure every admin has an identity row (lazy ensure).
create or replace function public.admin_ensure_identity(p_user_id uuid default auth.uid())
returns public.admin_identities
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.admin_identities;
  v_name text;
  v_code text;
  v_role public.user_role;
begin
  if p_user_id is null then
    raise exception 'user required' using errcode = '22023';
  end if;

  -- Callers: service_role / trusted GUC, or an authenticated admin.
  if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
     and current_setting('zoujj.trusted', true) is distinct from 'on'
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    perform public.assert_admin();
  end if;

  select role, coalesce(nullif(btrim(full_name), ''), split_part(coalesce(
    (select u.email::text from auth.users u where u.id = p_user_id), 'Admin'
  ), '@', 1))
  into v_role, v_name
  from public.profiles
  where id = p_user_id;

  if v_role is distinct from 'admin' then
    raise exception 'Target must be an admin.' using errcode = '22023';
  end if;

  select * into v from public.admin_identities where user_id = p_user_id;
  if found then
    return v;
  end if;

  v_code := public.next_admin_staff_code();
  insert into public.admin_identities (user_id, display_name, staff_code, mobile)
  values (p_user_id, left(v_name, 80), v_code, null)
  on conflict (user_id) do update set updated_at = now()
  returning * into v;

  return v;
end $$;

revoke all on function public.admin_ensure_identity(uuid) from public, anon;
grant execute on function public.admin_ensure_identity(uuid) to authenticated, service_role;

create or replace function public.admin_update_my_identity(
  p_display_name text,
  p_mobile text default null,
  p_staff_code text default null
)
returns public.admin_identities
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.admin_identities;
  v_name text := left(btrim(coalesce(p_display_name, '')), 80);
  v_mobile text := nullif(regexp_replace(btrim(coalesce(p_mobile, '')), '[\s-]', '', 'g'), '');
  v_code text := nullif(upper(btrim(coalesce(p_staff_code, ''))), '');
begin
  perform public.assert_admin();
  perform public.admin_ensure_identity(auth.uid());

  if char_length(v_name) < 2 then
    raise exception 'Display name must be at least 2 characters.' using errcode = '22023';
  end if;

  if v_mobile is not null and v_mobile !~ '^(03[0-9]{9}|\+92[0-9]{10}|\+[0-9]{10,14})$' then
    raise exception 'Mobile must match 03XXXXXXXXX, +92..., or +<digits>.' using errcode = '22023';
  end if;

  if v_code is not null and v_code !~ '^ZJ-ADM-[0-9]{4,}$' then
    raise exception 'Staff code must look like ZJ-ADM-0001.' using errcode = '22023';
  end if;

  update public.admin_identities
  set
    display_name = v_name,
    mobile = v_mobile,
    staff_code = coalesce(v_code, staff_code),
    updated_at = now()
  where user_id = auth.uid()
  returning * into v;

  return v;
end $$;

revoke all on function public.admin_update_my_identity(text, text, text) from public, anon;
grant execute on function public.admin_update_my_identity(text, text, text) to authenticated, service_role;

-- Admins may set another admin's staff code (ops / lead advisor).
create or replace function public.admin_set_staff_code(p_admin uuid, p_staff_code text)
returns public.admin_identities
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.admin_identities;
  v_code text := upper(btrim(coalesce(p_staff_code, '')));
begin
  perform public.assert_admin();
  if p_admin is null then
    raise exception 'admin id required' using errcode = '22023';
  end if;
  if v_code !~ '^ZJ-ADM-[0-9]{4,}$' then
    raise exception 'Staff code must look like ZJ-ADM-0001.' using errcode = '22023';
  end if;

  perform public.admin_ensure_identity(p_admin);

  update public.admin_identities
  set staff_code = v_code, updated_at = now()
  where user_id = p_admin
  returning * into v;

  return v;
end $$;

revoke all on function public.admin_set_staff_code(uuid, text) from public, anon;
grant execute on function public.admin_set_staff_code(uuid, text) to authenticated, service_role;

-- ---------- 2. Managed profile attribution (admin-only; never on profiles columns) ----------
create table if not exists public.managed_profile_attribution (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.managed_profile_attribution enable row level security;
alter table public.managed_profile_attribution force row level security;

drop policy if exists "managed_attribution: admin read" on public.managed_profile_attribution;
create policy "managed_attribution: admin read"
  on public.managed_profile_attribution for select to authenticated
  using (public.is_admin());

drop policy if exists "managed_attribution: admin write" on public.managed_profile_attribution;
create policy "managed_attribution: admin write"
  on public.managed_profile_attribution for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on table public.managed_profile_attribution from public, anon;
grant select, insert, update, delete on table public.managed_profile_attribution to authenticated, service_role;

create or replace function public.admin_record_managed_attribution(
  p_user_id uuid,
  p_created boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
     and current_setting('zoujj.trusted', true) is distinct from 'on' then
    perform public.assert_admin();
  end if;

  if p_user_id is null then
    raise exception 'user required' using errcode = '22023';
  end if;

  if me is null and coalesce(auth.jwt() ->> 'role', '') = 'service_role' then
    -- service_role create path still passes the acting admin via set_config
    me := nullif(current_setting('zoujj.acting_admin', true), '')::uuid;
  end if;

  if me is null then
    me := auth.uid();
  end if;

  if me is null then
    raise exception 'acting admin required' using errcode = '22023';
  end if;

  insert into public.managed_profile_attribution (user_id, created_by, updated_by, created_at, updated_at)
  values (
    p_user_id,
    case when p_created then me else null end,
    me,
    now(),
    now()
  )
  on conflict (user_id) do update
    set
      created_by = coalesce(public.managed_profile_attribution.created_by, excluded.created_by),
      updated_by = excluded.updated_by,
      updated_at = now();
end $$;

revoke all on function public.admin_record_managed_attribution(uuid, boolean) from public, anon;
grant execute on function public.admin_record_managed_attribution(uuid, boolean) to authenticated, service_role;

-- Paid tiers only when creating / flipping on admin-managed.
create or replace function public.assert_managed_paid_tier(p_tier public.package_tier)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_big_package_tier(p_tier) then
    raise exception 'MANAGED_TIER: Admin-managed profiles require Gold, Platinum, or Royal (not Free / DIY).'
      using errcode = '22023';
  end if;
end $$;

revoke all on function public.assert_managed_paid_tier(public.package_tier) from public, anon;
grant execute on function public.assert_managed_paid_tier(public.package_tier) to authenticated, service_role;

-- Harden admin_set_member_tier_and_flags: managed ⇒ paid tier
-- Must DROP first: CREATE OR REPLACE cannot change parameter defaults.
drop function if exists public.admin_set_member_tier_and_flags(uuid, public.package_tier, boolean, boolean, boolean);
create or replace function public.admin_set_member_tier_and_flags(
  p_user_id uuid,
  p_package_tier public.package_tier,
  p_is_admin_managed boolean,
  p_is_profile_locked boolean,
  p_is_visible boolean default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_user_id is null then
    raise exception 'user required' using errcode = '22023';
  end if;

  if coalesce(p_is_admin_managed, false) then
    perform public.assert_managed_paid_tier(p_package_tier);
  end if;

  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set
    package_tier = coalesce(p_package_tier, package_tier),
    is_admin_managed = coalesce(p_is_admin_managed, is_admin_managed),
    is_profile_locked = case
      when coalesce(p_is_admin_managed, is_admin_managed) then true
      else coalesce(p_is_profile_locked, is_profile_locked)
    end,
    is_visible = coalesce(p_is_visible, is_visible),
    is_vip = (coalesce(p_package_tier, package_tier) = 'royal_100k'::public.package_tier),
    email_2fa = case when coalesce(p_is_admin_managed, is_admin_managed) then false else email_2fa end,
    updated_at = now()
  where id = p_user_id;
  perform set_config('zoujj.trusted', 'off', true);

  if coalesce(p_is_admin_managed, false)
     or exists (select 1 from public.profiles where id = p_user_id and is_admin_managed) then
    perform public.admin_record_managed_attribution(p_user_id, false);
  end if;

  perform public.admin_log(
    'admin.set_tier_flags',
    p_user_id,
    jsonb_build_object(
      'package_tier', p_package_tier,
      'is_admin_managed', p_is_admin_managed,
      'is_profile_locked', p_is_profile_locked,
      'is_visible', p_is_visible
    )
  );
end $$;

revoke execute on function public.admin_set_member_tier_and_flags(uuid, public.package_tier, boolean, boolean, boolean) from public, anon;
grant execute on function public.admin_set_member_tier_and_flags(uuid, public.package_tier, boolean, boolean, boolean) to authenticated, service_role;

-- Expand admin_update_profile for managed edits + attribution
create or replace function public.admin_update_profile(p_id uuid, p_fields jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_managed boolean;
begin
  perform public.assert_admin();

  select is_admin_managed into v_managed from public.profiles where id = p_id;

  perform set_config('zoujj.trusted', 'on', true);
  update public.profiles set
    full_name = coalesce(nullif(p_fields ->> 'full_name', ''), full_name),
    city = case when p_fields ? 'city' then nullif(p_fields ->> 'city', '') else city end,
    area = coalesce(nullif(p_fields ->> 'area', ''), area),
    bio = case when p_fields ? 'bio' then nullif(p_fields ->> 'bio', '') else bio end,
    home_city = case when p_fields ? 'home_city' then nullif(p_fields ->> 'home_city', '') else home_city end,
    province = case when p_fields ? 'province' then nullif(p_fields ->> 'province', '') else province end,
    country = case when p_fields ? 'country' then nullif(p_fields ->> 'country', '') else country end,
    current_city_abroad = case when p_fields ? 'current_city_abroad' then nullif(p_fields ->> 'current_city_abroad', '') else current_city_abroad end,
    marital_status = case when p_fields ? 'marital_status' then nullif(p_fields ->> 'marital_status', '') else marital_status end,
    children_details = case when p_fields ? 'children_details' then nullif(p_fields ->> 'children_details', '') else children_details end,
    children_count = case
      when p_fields ? 'children_count' then nullif(p_fields ->> 'children_count', '')::smallint
      else children_count
    end,
    profession = case when p_fields ? 'profession' then nullif(p_fields ->> 'profession', '') else profession end,
    house = case when p_fields ? 'house' then nullif(p_fields ->> 'house', '') else house end,
    updated_at = now()
  where id = p_id;
  perform set_config('zoujj.trusted', 'off', true);

  if coalesce(v_managed, false) then
    perform public.admin_record_managed_attribution(p_id, false);
  end if;

  perform public.admin_log('admin.edit_profile', p_id, p_fields);
end $$;

revoke execute on function public.admin_update_profile(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_profile(uuid, jsonb) to authenticated, service_role;

-- ---------- 3. Storage: admin may upload on behalf of a non-exempt member ----------
drop policy if exists "photos bucket: admin write" on storage.objects;
create policy "photos bucket: admin write"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('photos', 'photos-blur')
    and public.is_admin()
    and public.try_parse_uuid((storage.foldername(name))[1]) is not null
    and not public.is_photo_exempt_profile(public.try_parse_uuid((storage.foldername(name))[1]))
  );

-- ---------- 4. admin_user_detail + admin_users include creator staff ----------
create or replace function public.admin_user_detail(p_id uuid)
returns table (id uuid, email text, last_sign_in_at timestamptz, profile jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  perform public.admin_log('admin.view_user', p_id);
  return query
    select
      p.id,
      u.email::text,
      u.last_sign_in_at,
      to_jsonb(p) || jsonb_build_object(
        'contact_email', c.contact_email,
        'login_email', u.email::text,
        'managed_created_by', a.created_by,
        'managed_updated_by', a.updated_by,
        'managed_created_at', a.created_at,
        'managed_updated_at', a.updated_at,
        'created_by_admin', case
          when ai.user_id is null then null
          else jsonb_build_object(
            'user_id', ai.user_id,
            'display_name', ai.display_name,
            'staff_code', ai.staff_code,
            'mobile', ai.mobile
          )
        end,
        'updated_by_admin', case
          when ui.user_id is null then null
          else jsonb_build_object(
            'user_id', ui.user_id,
            'display_name', ui.display_name,
            'staff_code', ui.staff_code,
            'mobile', ui.mobile
          )
        end
      )
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.managed_client_contacts c on c.user_id = p.id
    left join public.managed_profile_attribution a on a.user_id = p.id
    left join public.admin_identities ai on ai.user_id = a.created_by
    left join public.admin_identities ui on ui.user_id = a.updated_by
    where p.id = p_id;
end $$;

revoke execute on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated, service_role;

drop function if exists public.admin_users(text, text, int, int);
create or replace function public.admin_users(
  p_search text default null,
  p_status text default null,
  p_limit int default 25,
  p_offset int default 0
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
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

revoke execute on function public.admin_users(text, text, int, int) from public, anon;
grant execute on function public.admin_users(text, text, int, int) to authenticated, service_role;

-- Seed identities for any existing admins (idempotent).
do $$
declare
  r record;
begin
  perform set_config('zoujj.trusted', 'on', true);
  for r in select id from public.profiles where role = 'admin' loop
    perform public.admin_ensure_identity(r.id);
  end loop;
  perform set_config('zoujj.trusted', 'off', true);
end $$;
