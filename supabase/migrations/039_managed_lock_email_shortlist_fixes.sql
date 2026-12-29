-- Zoujj · Milestone 09 follow-up: harden admin-managed presentation accounts.
-- Fixes from hands-on testing of PR #9. Fully idempotent.
--
-- 1. Photo lock: SECURITY DEFINER trigger no longer bypasses via current_user=postgres;
--    RLS also blocks locked/managed owners from insert/update/delete; storage write tightened.
-- 2. GoTrue email bypass: managed Auth identities ALWAYS use @managed.zoujj.internal
--    (non-deliverable). Real client contact emails live in managed_client_contacts (admin-only).
--    Therefore POST /auth/v1/recover against a client's real email cannot find/email the
--    managed Auth user. Recover against the internal login address is undeliverable.
-- 3. suppress_managed_auth_email: service_role only (no anon/authenticated enumeration).
-- 4. managed_shortlists.note: column privilege — clients cannot SELECT note (admin RPC can).
-- 5. admin_create_contact_request: opposite gender + sender must have answered all gender Q&A
--    (same gates as member send; admin does not supply answers — complete sender Q&A first).
-- 6. masked_name: Title-Case remaining parts ("m. amjad khan" -> "M. Amjad Khan").

-- ---------- 1. Photo lock (trigger + RLS + storage) ----------
create or replace function public.guard_locked_profile_photos()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_uid uuid := coalesce(new.user_id, old.user_id);
begin
  -- IMPORTANT: do NOT trust current_user here. This function is SECURITY DEFINER, so
  -- current_user is the function owner (postgres) for every call and would always bypass.
  -- Allow only: service_role JWT, trusted GUC (admin RPCs / migrations), or is_admin().
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role'
     or current_setting('zoujj.trusted', true) = 'on'
     or public.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if exists (
    select 1 from public.profiles p
    where p.id = target_uid and (p.is_profile_locked or p.is_admin_managed)
  ) then
    raise exception 'PROFILE_LOCKED: Photos for managed profiles are updated by the ZOUJJ team.'
      using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists guard_locked_profile_photos on public.profile_photos;
create trigger guard_locked_profile_photos
  before insert or update or delete on public.profile_photos
  for each row execute function public.guard_locked_profile_photos();

-- RLS: locked / admin-managed owners cannot mutate their own photo rows via PostgREST
drop policy if exists "photos: own insert" on public.profile_photos;
create policy "photos: own insert" on public.profile_photos
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  );

drop policy if exists "photos: own update" on public.profile_photos;
create policy "photos: own update" on public.profile_photos
  for update to authenticated
  using (
    auth.uid() = user_id
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  )
  with check (auth.uid() = user_id);

drop policy if exists "photos: own delete" on public.profile_photos;
create policy "photos: own delete" on public.profile_photos
  for delete to authenticated
  using (
    auth.uid() = user_id
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  );

-- Admins may insert/update/delete any photo row (for managed presentation profiles)
drop policy if exists "photos: admin write" on public.profile_photos;
create policy "photos: admin write" on public.profile_photos
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Storage: managed / locked clients cannot upload or delete objects in their folder
drop policy if exists "photos bucket: own write" on storage.objects;
create policy "photos bucket: own write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('photos', 'photos-blur')
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  );

drop policy if exists "photos bucket: own delete" on storage.objects;
create policy "photos bucket: own delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('photos', 'photos-blur')
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.is_profile_locked or p.is_admin_managed)
    )
  );

-- ---------- 2. Managed Auth emails = @managed.zoujj.internal; contact admin-only ----------
create table if not exists public.managed_client_contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  contact_email text,
  updated_at timestamptz not null default now()
);

alter table public.managed_client_contacts enable row level security;

drop policy if exists "managed_contacts: admin only" on public.managed_client_contacts;
create policy "managed_contacts: admin only"
  on public.managed_client_contacts for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.managed_client_contacts from public, anon;
grant select, insert, update, delete on public.managed_client_contacts to authenticated, service_role;

create or replace function public.is_managed_login_email(p_email text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(btrim(coalesce(p_email, ''))) like '%@managed.zoujj.internal'
$$;

create or replace function public.managed_login_email_for(p_user_id uuid)
returns text language sql immutable set search_path = '' as $$
  select 'managed-' || replace(p_user_id::text, '-', '') || '@managed.zoujj.internal'
$$;

-- Migrate / normalize managed Auth identities (also callable from tests & ops)
create or replace function public.normalize_managed_auth_identities()
returns int language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_login text;
  n int := 0;
begin
  if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
     and current_setting('zoujj.trusted', true) is distinct from 'on'
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    raise exception 'service_role only' using errcode = '42501';
  end if;

  for r in
    select p.id, p.email as contact, u.email as auth_email
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.is_admin_managed
  loop
    if nullif(btrim(coalesce(r.contact, '')), '') is not null
       and not public.is_managed_login_email(r.contact) then
      insert into public.managed_client_contacts (user_id, contact_email, updated_at)
      values (r.id, lower(btrim(r.contact)), now())
      on conflict (user_id) do update
        set contact_email = coalesce(public.managed_client_contacts.contact_email, excluded.contact_email),
            updated_at = now();
    end if;

    if nullif(btrim(coalesce(r.auth_email, '')), '') is not null
       and not public.is_managed_login_email(r.auth_email) then
      insert into public.managed_client_contacts (user_id, contact_email, updated_at)
      values (r.id, lower(btrim(r.auth_email)), now())
      on conflict (user_id) do update
        set contact_email = coalesce(public.managed_client_contacts.contact_email, excluded.contact_email),
            updated_at = now();
    end if;

    perform set_config('zoujj.trusted', 'on', true);
    update public.profiles set email = null where id = r.id and is_admin_managed;
    perform set_config('zoujj.trusted', 'off', true);

    v_login := public.managed_login_email_for(r.id);
    if r.auth_email is distinct from v_login then
      update auth.users set email = v_login where id = r.id;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.normalize_managed_auth_identities() from public, anon, authenticated;
grant execute on function public.normalize_managed_auth_identities() to service_role;

select public.normalize_managed_auth_identities();

-- Admin detail includes contact_email from the admin-only contacts table
create or replace function public.admin_user_detail(p_id uuid)
returns table (id uuid, email text, last_sign_in_at timestamptz, profile jsonb)
language plpgsql security definer set search_path = '' as $$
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
        'login_email', u.email::text
      )
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.managed_client_contacts c on c.user_id = p.id
    where p.id = p_id;
end $$;
revoke execute on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated, service_role;

-- Upsert helper for admin/server when creating managed members
create or replace function public.admin_set_managed_contact(p_user_id uuid, p_contact_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role' then
    perform public.assert_admin();
  end if;
  if p_user_id is null then
    raise exception 'user required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and is_admin_managed) then
    raise exception 'Target must be an admin-managed member.' using errcode = '22023';
  end if;
  insert into public.managed_client_contacts (user_id, contact_email, updated_at)
  values (p_user_id, nullif(lower(btrim(coalesce(p_contact_email, ''))), ''), now())
  on conflict (user_id) do update
    set contact_email = excluded.contact_email, updated_at = now();
end $$;
revoke execute on function public.admin_set_managed_contact(uuid, text) from public, anon;
grant execute on function public.admin_set_managed_contact(uuid, text) to authenticated, service_role;

-- ---------- 3. suppress_managed_auth_email: service_role only ----------
create or replace function public.suppress_managed_auth_email(p_email text, p_action text default 'password_reset')
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_norm text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
begin
  -- Defense in depth: even if somehow executed, only service_role JWT may call this.
  if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
     and current_setting('zoujj.trusted', true) is distinct from 'on'
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    raise exception 'service_role only' using errcode = '42501';
  end if;

  if v_norm = '' then return false; end if;

  -- Internal managed login handles are always suppressed
  if public.is_managed_login_email(v_norm) then
    select p.id into v_uid
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.is_admin_managed and lower(u.email) = v_norm
    limit 1;
    if v_uid is not null then
      insert into public.events (user_id, event_type, target_id, meta)
      values (null, 'managed_account.email_suppressed', v_uid,
              jsonb_build_object('action', left(coalesce(p_action, 'auth'), 40), 'login_email', true));
      return true;
    end if;
  end if;

  -- Contact email match (admin-only table) — for legacy tooling; GoTrue never uses these as Auth IDs
  select c.user_id into v_uid
  from public.managed_client_contacts c
  join public.profiles p on p.id = c.user_id
  where p.is_admin_managed and lower(coalesce(c.contact_email, '')) = v_norm
  limit 1;

  if v_uid is null then
    select p.id into v_uid
    from public.profiles p
    where p.is_admin_managed and lower(coalesce(p.email, '')) = v_norm
    limit 1;
  end if;

  if v_uid is null then
    return false;
  end if;

  insert into public.events (user_id, event_type, target_id, meta)
  values (
    null,
    'managed_account.email_suppressed',
    v_uid,
    jsonb_build_object('action', left(coalesce(p_action, 'auth'), 40))
  );
  return true;
end $$;
revoke execute on function public.suppress_managed_auth_email(text, text) from public, anon, authenticated;
grant execute on function public.suppress_managed_auth_email(text, text) to service_role;

-- ---------- 4. Hide shortlist.note from managed clients ----------
revoke select on public.managed_shortlists from public, anon, authenticated;
grant select (managed_user_id, candidate_id, created_by, created_at)
  on public.managed_shortlists to authenticated;
grant select on public.managed_shortlists to service_role;
-- Admin list RPC remains security definer and can still read note.

-- ---------- 5. Opposite gender + sender Q&A on send paths ----------
create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_p record;
  rec_p record;
  v_status public.request_status;
  rid uuid;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_request', 10, 2);

  if p_recipient = me then
    raise exception 'cannot request yourself';
  end if;

  select p.id, p.package_tier, p.is_admin_managed, p.gender into me_p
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

  v_status := case
    when public.is_big_package_tier(rec_p.package_tier) then 'pending_admin'::public.request_status
    else 'pending'::public.request_status
  end;

  insert into public.contact_requests (sender_id, recipient_id, status)
  values (me, p_recipient, v_status)
  returning id into rid;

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
  -- Same rule as member send: sender must have answered all active gender Q&A first.
  -- Admins do not supply answers here — complete the sender's compatibility Q&A, then send.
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

  insert into public.contact_requests (sender_id, recipient_id, status)
  values (p_sender, p_recipient, v_status)
  returning id into rid;

  perform set_config('zoujj.admin_direct_deliver', 'off', true);

  perform public.admin_log(
    'admin.create_request',
    p_sender,
    jsonb_build_object('request_id', rid, 'recipient_id', p_recipient, 'tier', sp.package_tier, 'status', v_status)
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

-- Prefer opposite-gender candidates first (already) and filter same-gender out of same-tier send pool
create or replace function public.admin_candidate_pool(
  p_for_user uuid,
  p_same_tier_only boolean default false,
  p_limit int default 100
) returns table(
  id uuid,
  full_name text,
  email text,
  gender public.gender_type,
  city text,
  package_tier public.package_tier,
  is_admin_managed boolean
) language plpgsql stable security definer set search_path = '' as $$
declare
  u record;
begin
  perform public.assert_admin();
  select p.id, p.gender, p.package_tier into u from public.profiles p where p.id = p_for_user;
  if u.id is null then return; end if;

  return query
    select
      p.id, p.full_name, au.email::text, p.gender, p.city, p.package_tier, p.is_admin_managed
    from public.profiles p
    join auth.users au on au.id = p.id
    where p.id <> p_for_user
      and p.role = 'member'
      and p.status = 'active'
      and p.is_complete
      and not public.is_blocked(p_for_user, p.id)
      and (u.gender is null or p.gender is distinct from u.gender)
      and (not p_same_tier_only or p.package_tier = u.package_tier)
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 100), 1), 300);
end $$;
revoke execute on function public.admin_candidate_pool(uuid, boolean, int) from public, anon;
grant execute on function public.admin_candidate_pool(uuid, boolean, int) to authenticated, service_role;

-- ---------- 6. masked_name Title-Case ----------
create or replace function public.masked_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  with parts as (
    select regexp_split_to_array(nullif(btrim(coalesce(full_name, '')), ''), '\s+') p
  ),
  titled as (
    select array(
      select upper(left(part, 1)) || lower(substr(part, 2))
      from unnest(p) with ordinality as t(part, ord)
      order by ord
    ) as words
    from parts
  )
  select case
    when words is null or cardinality(words) = 0 then 'Member'
    when cardinality(words) = 1 then words[1]
    else left(words[1], 1) || '. ' || array_to_string(words[2:cardinality(words)], ' ')
  end from titled
$$;
