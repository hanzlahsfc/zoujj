-- Zoujj · Post-acceptance Q&A: predefined questions with radio-button answers.
-- Shows only on mutually accepted connections. Each user answers for themselves;
-- both can see the other's answers. No free-text chat.

-- ---------- questions (config table) ----------
create table public.qa_questions (
  id smallint primary key,
  question_en text not null,
  question_ur text,  -- optional Urdu translation
  options jsonb not null,  -- array of answer choices, e.g. ["Yes", "No", "Maybe"]
  sort smallint not null,
  active boolean not null default true
);

alter table public.qa_questions enable row level security;
create policy "qa_questions: authenticated members read active"
  on public.qa_questions for select to authenticated using (active);

-- Seed placeholder questions (English only).
-- TODO: Replace with real questions from client or Urdu question set if found.
insert into public.qa_questions (id, question_en, question_ur, options, sort, active) values
  (1, 'Do you prefer city or countryside living?', null, '["City", "Countryside", "No preference"]', 1, true),
  (2, 'Are you willing to relocate after marriage?', null, '["Yes", "No", "Open to discussion"]', 2, true),
  (3, 'Do you want children?', null, '["Yes", "No", "Maybe in the future"]', 3, true),
  (4, 'What is your ideal wedding style?', null, '["Small intimate gathering", "Large traditional ceremony", "Flexible"]', 4, true),
  (5, 'How important is career to you?', null, '["Very important", "Somewhat important", "Not a priority"]', 5, true),
  (6, 'Do you prefer joint or nuclear family living?', null, '["Joint family", "Nuclear family", "Either is fine"]', 6, true),
  (7, 'How often do you practice religious obligations?', null, '["Regularly", "Occasionally", "Rarely"]', 7, true),
  (8, 'What are your hobbies?', null, '["Sports", "Arts/Crafts", "Reading", "Travel", "Technology"]', 8, true);

-- ---------- answers table ----------
create table public.qa_answers (
  user_id uuid not null references auth.users on delete cascade,
  connection_id uuid not null references public.contact_requests on delete cascade,
  question_id smallint not null references public.qa_questions,
  answer_index smallint not null check (answer_index >= 0),
  answered_at timestamptz not null default now(),
  primary key (user_id, connection_id, question_id)
);

create index qa_answers_connection_idx on public.qa_answers (connection_id);
alter table public.qa_answers enable row level security;

-- Both parties in a connection can read all answers for that connection.
-- Respects blocking: if either party has blocked the other, no access.
create policy "qa_answers: both parties read connection answers"
  on public.qa_answers for select to authenticated
  using (
    exists (
      select 1 from public.contact_requests r
      where r.id = connection_id
        and r.status = 'accepted'
        and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  );

-- Members update their own existing answers.
-- Must be accepted connection participant, and neither side has blocked the other.
create policy "qa_answers: member updates own"
  on public.qa_answers for update to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.contact_requests r
      where r.id = connection_id
        and r.status = 'accepted'
        and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.contact_requests r
      where r.id = connection_id
        and r.status = 'accepted'
        and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  );

-- ---------- RPC: save Q&A answer (security definer) ----------
-- Validates: connection accepted, caller is participant, no blocks, answer_index in range.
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
  -- Check connection exists, is accepted, and caller is a participant
  select * into r from public.contact_requests
  where id = p_connection_id
    and status = 'accepted'
    and (sender_id = me or recipient_id = me);

  if not found then
    return query select false, 'Connection not found or not accepted';
    return;
  end if;

  -- Check neither party has blocked the other
  if public.is_blocked(r.sender_id, r.recipient_id) then
    return query select false, 'Access blocked';
    return;
  end if;

  -- Check question exists and get options
  select * into q from public.qa_questions where id = p_question_id and active;
  if not found then
    return query select false, 'Question not found';
    return;
  end if;

  -- Validate answer_index is within bounds
  if p_answer_index < 0 or p_answer_index >= jsonb_array_length(q.options) then
    return query select false, 'Invalid answer choice';
    return;
  end if;

  -- Upsert the answer
  insert into public.qa_answers (user_id, connection_id, question_id, answer_index)
  values (me, p_connection_id, p_question_id, p_answer_index)
  on conflict (user_id, connection_id, question_id)
  do update set answer_index = excluded.answer_index, answered_at = now();

  return query select true, null::text;
end $$;
revoke execute on function public.save_qa_answer(uuid, smallint, smallint) from public, anon;

-- ---------- RPC: get Q&A for a connection ----------
-- Returns questions with both users' answers (null if not answered yet).
-- Respects blocking.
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
  -- Verify this connection exists, is accepted, and I'm part of it
  select * into r from public.contact_requests
  where id = p_connection_id
    and status = 'accepted'
    and (sender_id = me or recipient_id = me);

  if not found then
    raise exception 'connection not found or not accessible' using errcode = '42501';
  end if;

  -- Check for blocks
  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  -- Determine the other user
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
