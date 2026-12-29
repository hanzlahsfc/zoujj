-- Zoujj: let an admin set the per-head entry fee from the event form.
--
-- The event form has no entry fee field yet, so an admin cannot see or change
-- the Rs 500 per person figure without SQL. This adds a small admin-only RPC
-- that the form saves alongside the rest of the event fields.
--
-- Safe to re-run.

begin;

create or replace function public.admin_event_set_fee(p_id uuid, p_fee int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();

  if p_id is null then
    raise exception 'event id required' using errcode = '22023';
  end if;

  if p_fee is null or p_fee < 0 then
    raise exception 'entry fee must be zero or more' using errcode = '22023';
  end if;

  update public.zoujj_events
  set entry_fee_pkr = p_fee,
      updated_at = now()
  where id = p_id;

  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  perform public.admin_log('event.entry_fee_updated', p_id, jsonb_build_object('entry_fee_pkr', p_fee));
end $$;

revoke execute on function public.admin_event_set_fee(uuid, int) from public, anon;
grant execute on function public.admin_event_set_fee(uuid, int) to authenticated, service_role;

commit;
