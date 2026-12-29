-- Zoujj · Reconsider a declined request.
-- Client request: members sometimes rethink a decline; the recipient (the one
-- who declined) can reopen the request back to pending and then accept or
-- decline again. Sender cannot reopen — the decision stays the candidate's.
create or replace function public.reopen_contact_request(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.contact_requests
     set status = 'pending'::public.request_status, responded_at = null
   where id = p_request and recipient_id = me and status = 'rejected';
  if not found then raise exception 'request not found'; end if;
  insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'contact_request.reopened', p_request, null);
end $$;
