-- Respond contact request: accepting requires the recipient's own Q&A to be complete
create or replace function public.respond_contact_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
begin
  perform public.require_complete_profile();
  if p_accept and not public.member_has_answered_all_qa(me) then
    raise exception 'answer compatibility questions first';
  end if;
  update public.contact_requests
    set status = case when p_accept then 'accepted'::public.request_status else 'rejected'::public.request_status end,
        responded_at = now()
    where id = p_request and recipient_id = me and status = 'pending'
    returning * into r;
  if not found then raise exception 'request not found'; end if;

  insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.' || case when p_accept then 'accepted' else 'rejected' end, p_request, null);

  if exists (
    select 1 from public.profiles p
    where p.id in (r.sender_id, r.recipient_id) and p.is_admin_managed
  ) then
    insert into public.events (user_id, event_type, target_id, meta)
    values (
      me,
      'managed_account.request_alert',
      r.sender_id,
      jsonb_build_object('request_id', p_request, 'accepted', p_accept, 'event', 'request_responded')
    );
  end if;
end $$;
revoke execute on function public.respond_contact_request(uuid, boolean) from public, anon;
grant execute on function public.respond_contact_request(uuid, boolean) to authenticated, service_role;
