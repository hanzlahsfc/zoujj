-- Zoujj: expose the per-head entry fee on the public event RPC.
--
-- 057 added zoujj_events.entry_fee_pkr, but event_by_slug still returned the
-- 055 column list, so the landing page read no fee and showed "Entry is free".
-- This recreates event_by_slug and admin_events_list with entry_fee_pkr
-- included. No other behaviour changes.
--
-- Safe to re-run.

begin;

-- Return type changes, so the functions must be dropped first.
drop function if exists public.event_by_slug(text);
drop function if exists public.admin_events_list();

create or replace function public.event_by_slug(p_slug text)
returns table (
  id uuid, slug text, name text, city text, venue text, event_date date,
  time_label text, description text, contact_limit int, registration_open boolean,
  entry_fee_pkr int,
  created_by uuid, created_at timestamptz, updated_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select
    e.id, e.slug, e.name, e.city, e.venue, e.event_date,
    e.time_label, e.description, e.contact_limit, e.registration_open,
    e.entry_fee_pkr,
    e.created_by, e.created_at, e.updated_at
  from public.zoujj_events e
  where e.slug = lower(btrim(coalesce(p_slug, '')))
  limit 1
$$;
revoke execute on function public.event_by_slug(text) from public;
grant execute on function public.event_by_slug(text) to anon, authenticated, service_role;

create or replace function public.admin_events_list()
returns table (
  id uuid, slug text, name text, city text, venue text, event_date date,
  time_label text, description text, contact_limit int, registration_open boolean,
  entry_fee_pkr int,
  created_by uuid, created_at timestamptz, updated_at timestamptz,
  applicant_count bigint
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select
      e.id, e.slug, e.name, e.city, e.venue, e.event_date,
      e.time_label, e.description, e.contact_limit, e.registration_open,
      e.entry_fee_pkr,
      e.created_by, e.created_at, e.updated_at,
      (select count(*) from public.profiles p where p.event_id = e.id) as applicant_count
    from public.zoujj_events e
    order by e.event_date desc, e.created_at desc;
end $$;
revoke execute on function public.admin_events_list() from public, anon;
grant execute on function public.admin_events_list() to authenticated, service_role;

commit;
