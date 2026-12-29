-- Zoujj · Q&A redesign: answers belong to the MEMBER, not a connection.
-- Members answer once, any time. When someone has a contact request with you
-- (pending, accepted or rejected), they can view your answers to judge
-- compatibility — but each answer is revealed only for questions they have
-- also answered (no peeking). Enforced in the RPC, not just the UI.

-- ---------- restructure: answers keyed by member ----------
-- Existing rows keep their answer (user_id, question_id survives; a member's
-- duplicate answers across connections collapse to the latest).
create temp table _qa_keep as
  select distinct on (user_id, question_id) user_id, question_id, answer_index, answered_at
  from public.qa_answers order by user_id, question_id, answered_at desc;
truncate public.qa_answers;
-- policies depend on connection_id; drop them before the column
drop policy if exists "qa_answers: both parties read connection answers" on public.qa_answers;
drop policy if exists "qa_answers: member updates own" on public.qa_answers;
alter table public.qa_answers drop constraint qa_answers_pkey;
drop index if exists public.qa_answers_connection_idx;
alter table public.qa_answers drop column connection_id;
alter table public.qa_answers add primary key (user_id, question_id);
insert into public.qa_answers (user_id, question_id, answer_index, answered_at)
  select user_id, question_id, answer_index, answered_at from _qa_keep;
drop table _qa_keep;

-- ---------- policies ----------
-- Own answers always readable; another member's only when a request exists
-- between the two of you and neither has blocked the other.
create policy "qa_answers: own + request-linked read"
  on public.qa_answers for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.contact_requests r
      where ((r.sender_id = auth.uid() and r.recipient_id = user_id)
          or (r.recipient_id = auth.uid() and r.sender_id = user_id))
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  );

create policy "qa_answers: member updates own"
  on public.qa_answers for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
-- no insert policy: writes go through save_qa_answer only

-- ---------- RPC: answer one of my questions ----------
drop function if exists public.save_qa_answer(uuid, smallint, smallint);
create or replace function public.save_qa_answer(p_question_id smallint, p_answer_index smallint)
returns table(success boolean, error_msg text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  q record;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('qa_answer', 60, 30);

  select * into q from public.qa_questions where id = p_question_id and active;
  if not found then
    return query select false, 'Question not found';
    return;
  end if;
  if p_answer_index < 0 or p_answer_index >= jsonb_array_length(q.options) then
    return query select false, 'Invalid answer choice';
    return;
  end if;

  insert into public.qa_answers (user_id, question_id, answer_index)
  values (me, p_question_id, p_answer_index)
  on conflict (user_id, question_id)
  do update set answer_index = excluded.answer_index, answered_at = now();

  return query select true, null::text;
end $$;
revoke execute on function public.save_qa_answer(smallint, smallint) from public, anon;

-- ---------- RPC: view a request-linked member's answers ----------
-- Any request between us (pending/accepted/rejected) unlocks it — recipients
-- need it BEFORE deciding. No-peek: their_answer_index is NULL until the
-- caller has answered that same question.
drop function if exists public.get_connection_qa(uuid);
create or replace function public.get_connection_qa(p_connection_id uuid)
returns table(
  question_id smallint,
  question_en text,
  question_ur text,
  options jsonb,
  sort smallint,
  my_answer_index smallint,
  their_answer_index smallint,
  other_id uuid,
  other_name text,
  request_status public.request_status
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  other_user uuid;
begin
  select cr.* into r from public.contact_requests cr
  where cr.id = p_connection_id and (cr.sender_id = me or cr.recipient_id = me);
  if not found then
    raise exception 'request not found' using errcode = '42501';
  end if;
  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  other_user := case when r.sender_id = me then r.recipient_id else r.sender_id end;

  return query
  select q.id, q.question_en, q.question_ur, q.options, q.sort,
         mine.answer_index,
         case when mine.answer_index is not null then theirs.answer_index end,
         other_user,
         case when r.status = 'accepted' then p.full_name else public.masked_name(p.full_name) end,
         r.status
  from public.qa_questions q
  join public.profiles p on p.id = other_user
  left join public.qa_answers mine   on mine.question_id = q.id and mine.user_id = me
  left join public.qa_answers theirs on theirs.question_id = q.id and theirs.user_id = other_user
  where q.active
  order by q.sort;
end $$;
revoke execute on function public.get_connection_qa(uuid) from public, anon;

-- ---------- RPC: my own answers (for the "My answers" page) ----------
create or replace function public.get_my_qa()
returns table(
  question_id smallint, question_en text, question_ur text,
  options jsonb, sort smallint, my_answer_index smallint
) language sql stable security definer set search_path = '' as $$
  select q.id, q.question_en, q.question_ur, q.options, q.sort, a.answer_index
  from public.qa_questions q
  left join public.qa_answers a on a.question_id = q.id and a.user_id = auth.uid()
  where q.active
  order by q.sort;
$$;
revoke execute on function public.get_my_qa() from public, anon;
