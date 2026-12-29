-- Zoujj · Q&A becomes visible once a request is DECIDED (accepted or rejected),
-- never while pending. Members still only ever see each other's answers.

drop policy "qa_answers: both parties read connection answers" on public.qa_answers;
create policy "qa_answers: both parties read connection answers"
  on public.qa_answers for select to authenticated
  using (
    exists (
      select 1 from public.contact_requests r
      where r.id = connection_id
        and r.status in ('accepted', 'rejected')
        and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  );

drop policy "qa_answers: member updates own" on public.qa_answers;
create policy "qa_answers: member updates own"
  on public.qa_answers for update to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.contact_requests r
      where r.id = connection_id
        and r.status in ('accepted', 'rejected')
        and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.contact_requests r
      where r.id = connection_id
        and r.status in ('accepted', 'rejected')
        and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  );

create or replace function public.save_qa_answer(
  p_connection_id uuid,
  p_question_id smallint,
  p_answer_index smallint
)
returns table(success boolean, error_msg text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  q record;
begin
  select * into r from public.contact_requests
  where id = p_connection_id
    and status in ('accepted', 'rejected')
    and (sender_id = me or recipient_id = me);

  if not found then
    return query select false, 'Connection not found or not decided';
    return;
  end if;

  if public.is_blocked(r.sender_id, r.recipient_id) then
    return query select false, 'Access blocked';
    return;
  end if;

  select * into q from public.qa_questions where id = p_question_id and active;
  if not found then
    return query select false, 'Question not found';
    return;
  end if;

  if p_answer_index < 0 or p_answer_index >= jsonb_array_length(q.options) then
    return query select false, 'Invalid answer choice';
    return;
  end if;

  insert into public.qa_answers (user_id, connection_id, question_id, answer_index)
  values (me, p_connection_id, p_question_id, p_answer_index)
  on conflict (user_id, connection_id, question_id)
  do update set answer_index = excluded.answer_index, answered_at = now();

  return query select true, null::text;
end $$;
revoke execute on function public.save_qa_answer(uuid, smallint, smallint) from public, anon;

create or replace function public.get_connection_qa(p_connection_id uuid)
returns table(
  question_id smallint,
  question_en text,
  question_ur text,
  options jsonb,
  sort smallint,
  my_answer_index smallint,
  their_answer_index smallint
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  other_user uuid;
  r record;
begin
  select * into r from public.contact_requests
  where id = p_connection_id
    and status in ('accepted', 'rejected')
    and (sender_id = me or recipient_id = me);

  if not found then
    raise exception 'connection not found or not accessible' using errcode = '42501';
  end if;

  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  other_user := case when r.sender_id = me then r.recipient_id else r.sender_id end;

  return query
  select q.id, q.question_en, q.question_ur, q.options, q.sort,
         (select a.answer_index from public.qa_answers a where a.connection_id = p_connection_id and a.user_id = me and a.question_id = q.id),
         (select a.answer_index from public.qa_answers a where a.connection_id = p_connection_id and a.user_id = other_user and a.question_id = q.id)
  from public.qa_questions q
  where q.active
  order by q.sort;
end $$;
revoke execute on function public.get_connection_qa(uuid) from public, anon;
