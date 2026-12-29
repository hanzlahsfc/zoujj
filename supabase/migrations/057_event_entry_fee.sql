-- Zoujj: per-head event entry fee + event registrations.
--
-- Client pricing model for the 27 Dec Gulshan Ravi event:
--   * Rs 500 per person attending, paid at the door / to the team.
--   * Profile creation is free.
--   * Candidate + mother + father = 3 heads = Rs 1500.
--   * Tea and printing are separate costs handled offline, not by the platform.
--
-- What this migration does
--   1. Adds zoujj_events.entry_fee_pkr (int, default 0) and sets it to 500 for
--      the gulshan-ravi-27-dec event when that row exists.
--   2. Creates public.zoujj_event_registrations, one row per (event, user),
--      holding the attendee head count and the computed fee. RLS is on with no
--      policies and no grants to anon/authenticated: members write through
--      event_join(), admins read/update through the admin RPCs, service_role
--      has full access.
--   3. event_join(p_event, p_attendees): authenticated caller registers for an
--      open event, or changes their head count. fee_pkr in the registration row
--      is the total owed (entry_fee_pkr * attendees). The caller's profile is
--      attached to the event only while profiles.event_id is null, so an event
--      member is never moved out of another event (or out of main).
--   4. admin_event_registrations(p_event) and admin_set_event_fee_paid(p_id,
--      p_paid), both gated by public.assert_admin() / public.is_admin().
--
-- Safe to re-run.

begin;

-- ---------- 1. entry fee on events ----------

alter table public.zoujj_events
  add column if not exists entry_fee_pkr int not null default 0;

update public.zoujj_events
set entry_fee_pkr = 500,
    updated_at = now()
where slug = 'gulshan-ravi-27-dec'
  and entry_fee_pkr is distinct from 500;

-- ---------- 2. registrations table ----------

create table if not exists public.zoujj_event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.zoujj_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  attendees smallint not null default 1 check (attendees between 1 and 10),
  fee_pkr int not null,
  paid boolean not null default false,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create index if not exists zoujj_event_registrations_user_id_idx
  on public.zoujj_event_registrations(user_id);

alter table public.zoujj_event_registrations enable row level security;

revoke all on table public.zoujj_event_registrations from public, anon, authenticated;
grant all on table public.zoujj_event_registrations to service_role;

-- ---------- 3. event_join ----------

create or replace function public.event_join(
  p_event uuid,
  p_attendees smallint default 1
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_event record;
  v_entry_fee int;
  v_attendees smallint;
  v_total int;
  v_attendees_out smallint;
  v_fee_out int;
  v_already boolean;
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_event is null then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  select e.id, e.entry_fee_pkr, e.registration_open
  into v_event
  from public.zoujj_events e
  where e.id = p_event;

  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  if not coalesce(v_event.registration_open, false) then
    raise exception 'event registration closed' using errcode = '42501';
  end if;

  if p_attendees is null or p_attendees < 1 or p_attendees > 10 then
    raise exception 'attendees must be between 1 and 10' using errcode = '22023';
  end if;

  v_attendees := p_attendees;
  v_entry_fee := coalesce(v_event.entry_fee_pkr, 0);
  v_total := v_entry_fee * v_attendees;

  -- Upsert the caller's registration. paid stays as is unless the amount
  -- changed (attendees or fee), in which case the old payment no longer
  -- covers the registration and it goes back to unpaid.
  insert into public.zoujj_event_registrations as r (
    event_id, user_id, attendees, fee_pkr, paid, paid_at
  ) values (
    p_event, me, v_attendees, v_total, false, null
  )
  on conflict (event_id, user_id) do update
    set attendees = excluded.attendees,
        fee_pkr = excluded.fee_pkr,
        paid = case
          when r.paid and (
            r.attendees is distinct from excluded.attendees
            or r.fee_pkr is distinct from excluded.fee_pkr
          ) then false
          else r.paid
        end,
        paid_at = case
          when r.paid and (
            r.attendees is distinct from excluded.attendees
            or r.fee_pkr is distinct from excluded.fee_pkr
          ) then null
          else r.paid_at
        end
  returning r.attendees, r.fee_pkr, (xmax <> 0)
  into v_attendees_out, v_fee_out, v_already;

  -- Attach the profile to the event only when it has no event yet. A member
  -- of another event (or an admin-moved main member) is left where they are.
  update public.profiles p
  set event_id = p_event,
      updated_at = now()
  where p.id = me
    and p.event_id is null;

  return jsonb_build_object(
    'fee_pkr', v_fee_out,
    'attendees', v_attendees_out,
    'total_pkr', v_fee_out,
    'already', v_already
  );
end $$;
revoke execute on function public.event_join(uuid, smallint) from public, anon;
grant execute on function public.event_join(uuid, smallint) to authenticated, service_role;

-- ---------- 4. admin_event_registrations ----------

create or replace function public.admin_event_registrations(p_event uuid)
returns table (
  id uuid, user_id uuid, full_name text, email text, mobile text,
  attendees smallint, fee_pkr int, paid boolean, paid_at timestamptz,
  created_at timestamptz, is_complete boolean, is_visible boolean
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_event is null then
    raise exception 'event required' using errcode = '22023';
  end if;
  return query
    select
      r.id,
      r.user_id,
      p.full_name,
      coalesce(nullif(p.email, ''), u.email::text) as email,
      p.mobile,
      r.attendees,
      r.fee_pkr,
      r.paid,
      r.paid_at,
      r.created_at,
      p.is_complete,
      p.is_visible
    from public.zoujj_event_registrations r
    left join public.profiles p on p.id = r.user_id
    left join auth.users u on u.id = r.user_id
    where r.event_id = p_event
    order by r.created_at desc, r.id desc;
end $$;
revoke execute on function public.admin_event_registrations(uuid) from public, anon;
grant execute on function public.admin_event_registrations(uuid) to authenticated, service_role;

-- ---------- 5. admin_set_event_fee_paid ----------

create or replace function public.admin_set_event_fee_paid(
  p_id uuid,
  p_paid boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_paid boolean := coalesce(p_paid, false);
  v_event uuid;
begin
  perform public.assert_admin();
  if p_id is null then
    raise exception 'registration required' using errcode = '22023';
  end if;

  update public.zoujj_event_registrations r
  set paid = v_paid,
      paid_at = case when v_paid then coalesce(r.paid_at, now()) else null end
  where r.id = p_id
  returning r.event_id into v_event;

  if not found then
    raise exception 'registration not found' using errcode = 'P0002';
  end if;

  perform public.admin_log(
    case when v_paid then 'admin.event_fee_paid' else 'admin.event_fee_unpaid' end,
    null,
    jsonb_build_object('registration_id', p_id, 'event_id', v_event, 'paid', v_paid)
  );
end $$;
revoke execute on function public.admin_set_event_fee_paid(uuid, boolean) from public, anon;
grant execute on function public.admin_set_event_fee_paid(uuid, boolean) to authenticated, service_role;

commit;
