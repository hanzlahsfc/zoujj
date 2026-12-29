-- Zoujj · Q&A model finalised: only the request SENDER answers; the recipient
-- views the sender's answers read-only before deciding. No answer-trading.

drop function if exists public.get_connection_qa(uuid);
create or replace function public.get_connection_qa(p_connection_id uuid)
returns table(
  question_id smallint,
  question_en text,
  question_ur text,
  options jsonb,
  sort smallint,
  sender_answer_index smallint,
  viewer_is_sender boolean,
  other_name text,
  request_status public.request_status
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
begin
  select cr.* into r from public.contact_requests cr
  where cr.id = p_connection_id and (cr.sender_id = me or cr.recipient_id = me);
  if not found then
    raise exception 'request not found' using errcode = '42501';
  end if;
  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  return query
  select q.id, q.question_en, q.question_ur, q.options, q.sort,
         a.answer_index,
         r.sender_id = me,
         case when r.status = 'accepted' then sp.full_name else public.masked_name(sp.full_name) end,
         r.status
  from public.qa_questions q
  join public.profiles sp on sp.id = r.sender_id
  left join public.qa_answers a on a.question_id = q.id and a.user_id = r.sender_id
  where q.active
  order by q.sort;
end $$;
revoke execute on function public.get_connection_qa(uuid) from public, anon;
