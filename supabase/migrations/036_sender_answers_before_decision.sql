-- Zoujj · recipient reviews the SENDER's compatibility answers BEFORE deciding.
-- get_connection_matchmaking only unlocks after acceptance; this RPC lets the
-- recipient (or the sender, reviewing what they shared) read the sender's
-- answered gender questions on any request they are a party to.

create or replace function public.get_request_answers(p_connection_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  sp record;
  answers jsonb;
begin
  perform public.require_complete_profile();

  select cr.* into r from public.contact_requests cr
  where cr.id = p_connection_id and (cr.sender_id = me or cr.recipient_id = me);
  if not found then
    raise exception 'request not found' using errcode = '42501';
  end if;
  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  select p.full_name, p.gender into sp from public.profiles p where p.id = r.sender_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_ur', q.question_ur,
        'question_en', q.question_en,
        'sort', q.sort,
        'answer', q.options->>a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into answers
  from public.qa_questions q
  join public.qa_answers a on a.question_id = q.id and a.user_id = r.sender_id
  where q.active
    and q.target_gender = sp.gender
    and a.answer_index >= 0
    and a.answer_index < jsonb_array_length(q.options);

  return jsonb_build_object(
    'request_id', r.id,
    'status', r.status::text,
    'viewer_is_sender', (r.sender_id = me),
    'sender_name', case when r.status = 'accepted' then sp.full_name else public.masked_name(sp.full_name) end,
    'answers', answers
  );
end $$;
revoke execute on function public.get_request_answers(uuid) from public, anon;
grant execute on function public.get_request_answers(uuid) to authenticated, service_role;
