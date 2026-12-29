-- Zoujj · admin visibility into contact requests.
-- Members can only read their own requests via RLS; this definer RPC gives
-- admins the full picture: who sent what to whom, when, and the outcome.

create or replace function public.admin_list_requests(
  p_user uuid default null,
  p_status public.request_status default null
) returns table(
  id uuid,
  sender_id uuid,
  sender_name text,
  recipient_id uuid,
  recipient_name text,
  status public.request_status,
  created_at timestamptz,
  responded_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
    select cr.id, cr.sender_id, sp.full_name, cr.recipient_id, rp.full_name,
           cr.status, cr.created_at, cr.responded_at
    from public.contact_requests cr
    join public.profiles sp on sp.id = cr.sender_id
    join public.profiles rp on rp.id = cr.recipient_id
    where (p_user is null or cr.sender_id = p_user or cr.recipient_id = p_user)
      and (p_status is null or cr.status = p_status)
    order by cr.created_at desc
    limit 500;
end $$;
revoke execute on function public.admin_list_requests(uuid, public.request_status) from public, anon;
