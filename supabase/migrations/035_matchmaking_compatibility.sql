-- Zoujj · Matchmaking Compatibility System (gender-specific Urdu MCQs + mutual WhatsApp exchange + post-Q&A decisions).
-- Fully idempotent: safe to re-run.

-- ---------- 1. Enums ----------
alter type public.request_status add value if not exists 'closed';

do $$ begin
  create type public.connection_decision_choice as enum ('exchange_whatsapp', 'packages', 'close');
exception when duplicate_object then null;
end $$;

-- ---------- 2. Gender-targeted Urdu questions ----------
alter table public.qa_questions
  add column if not exists target_gender public.gender_type;

-- Deactivate old English placeholder questions (ids 1..8) and any legacy untargeted rows
update public.qa_questions
set active = false
where id between 1 and 8 or target_gender is null;

alter table public.qa_questions drop constraint if exists qa_questions_active_gender_chk;
alter table public.qa_questions
  add constraint qa_questions_active_gender_chk check (not active or target_gender is not null);

-- Seed exact client Urdu compatibility questions:
-- 101..103 = answered by MALE members (مرحلہ 1: لڑکی کی طرف سے لڑکے کے لیے 3 سوالات)
-- 201..203 = answered by FEMALE members (مرحلہ 2: لڑکے کی طرف سے لڑکی کے لیے 3 سوالات)
insert into public.qa_questions (id, question_en, question_ur, options, sort, active, target_gender)
values
  (
    101,
    'شادی کے بعد رہائش اور خاندانی نظام کے حوالے سے آپ کی کیا ترجیح ہے؟',
    'شادی کے بعد رہائش اور خاندانی نظام کے حوالے سے آپ کی کیا ترجیح ہے؟',
    '["جوائنٹ فیملی (والدین اور فیملی کے ساتھ مل کر رہنا)", "سیپریٹ پورشن (ایک ہی گھر میں الگ پورشن یا پرائیویسی کے ساتھ)", "الگ گھر (مکمل طور پر علیحدہ رہائش)", "حالات اور باہمی مشورے کے مطابق لچک (Flexible)"]'::jsonb,
    1,
    true,
    'male'
  ),
  (
    102,
    'گھر کے اہم معاملات اور فیصلوں میں آپ شریکِ حیات کی رائے کو کس درجے میں رکھتے ہیں؟',
    'گھر کے اہم معاملات اور فیصلوں میں آپ شریکِ حیات کی رائے کو کس درجے میں رکھتے ہیں؟',
    '["تمام اہم فیصلے میاں بیوی کے باہمی مشورے سے ہونے چاہئیں", "ذاتی معاملات میں باہمی مشورہ، جبکہ بڑے خاندانی فیصلوں میں بڑوں کی رائے مقدم ہو", "گھر کے سربراہ کی حیثیت سے حتمی فیصلہ شوہر کا ہی ہونا چاہیے"]'::jsonb,
    2,
    true,
    'male'
  ),
  (
    103,
    'اپنی پیشہ ورانہ مصروفیات کے ساتھ آپ فیملی اور شریکِ حیات کو وقت دینے کو کس طرح دیکھتے ہیں؟',
    'اپنی پیشہ ورانہ مصروفیات کے ساتھ آپ فیملی اور شریکِ حیات کو وقت دینے کو کس طرح دیکھتے ہیں؟',
    '["کام اپنی جگہ، لیکن فیملی اور شریکِ حیات کو باقاعدہ وقت دینا میری اولین ترجیح ہے", "کام کی مصروفیت زیادہ رہتی ہے، لیکن ویک اینڈز اور خاص مواقع پر پورا وقت دیتا ہوں", "ابھی کیریئر یا کاروبار کو مستحکم کرنا میری پہلی ترجیح ہے"]'::jsonb,
    3,
    true,
    'male'
  ),
  (
    201,
    'سسرال اور خاندانی روایات کے ساتھ چلنے کے حوالے سے آپ کی کیا سوچ ہے؟',
    'سسرال اور خاندانی روایات کے ساتھ چلنے کے حوالے سے آپ کی کیا سوچ ہے؟',
    '["سسرال کو اپنا گھر سمجھ کر اور بڑوں کے احترام کے ساتھ چلنا سب سے اہم ہے", "باہمی عزت و احترام کے ساتھ اپنی ذاتی حدود اور پرائیویسی برقرار رکھنا پسند کرتی ہوں", "حالات کے مطابق توازن قائم کر کے چلنے پر یقین رکھتی ہوں"]'::jsonb,
    1,
    true,
    'female'
  ),
  (
    202,
    'آپ کے نزدیک ایک پرسکون اور خوشگوار ازدواجی زندگی کی سب سے بڑی بنیاد کیا ہے؟',
    'آپ کے نزدیک ایک پرسکون اور خوشگوار ازدواجی زندگی کی سب سے بڑی بنیاد کیا ہے؟',
    '["ایک دوسرے پر مکمل اعتماد، صبر اور ہر حال میں ساتھ نبھانا", "کھل کر بات چیت کرنا (Communication) اور ایک دوسرے کے مزاج کو سمجھنا", "مالی استحکام اور بہتر طرزِ زندگی"]'::jsonb,
    2,
    true,
    'female'
  ),
  (
    203,
    'شادی کے بعد سماجی میل جول اور تقریبات کے بارے میں آپ کا مزاج کیسا ہے؟',
    'شادی کے بعد سماجی میل جول اور تقریبات کے بارے میں آپ کا مزاج کیسا ہے؟',
    '["سادہ اور گھریلو مزاج—صرف قریبی رشتہ داروں اور ضروری تقریبات تک محدود", "معتدل مزاج—خاندان اور قریبی دوستوں کے ساتھ مناسب میل جول پسند ہے", "کافی سوشل مزاج—باہر آنا جانا اور سماجی تقریبات میں شرکت پسند ہے"]'::jsonb,
    3,
    true,
    'female'
  )
on conflict (id) do update set
  question_en = excluded.question_en,
  question_ur = excluded.question_ur,
  options = excluded.options,
  sort = excluded.sort,
  active = excluded.active,
  target_gender = excluded.target_gender;

-- ---------- 3. RLS tightening on qa_questions & qa_answers ----------
alter table public.qa_questions enable row level security;
drop policy if exists "qa_questions: authenticated members read active" on public.qa_questions;
drop policy if exists "qa_questions: authenticated members read own gender active" on public.qa_questions;
create policy "qa_questions: authenticated members read own gender active"
  on public.qa_questions for select to authenticated
  using (
    active and (
      public.is_admin()
      or target_gender = (select p.gender from public.profiles p where p.id = auth.uid())
    )
  );

alter table public.qa_answers enable row level security;
drop policy if exists "qa_answers: both parties read connection answers" on public.qa_answers;
drop policy if exists "qa_answers: own + request-linked read" on public.qa_answers;
drop policy if exists "qa_answers: own + accepted-connection read" on public.qa_answers;
drop policy if exists "qa_answers: member updates own" on public.qa_answers;

-- Members read their own active gender answers, or an accepted non-blocked connection's active gender answers.
-- Writes go exclusively through save_qa_answer() so target_gender + answer_index bounds cannot be bypassed.
create policy "qa_answers: own + accepted-connection read"
  on public.qa_answers for select to authenticated
  using (
    (
      user_id = auth.uid()
      and exists (
        select 1 from public.qa_questions q
        join public.profiles p on p.id = auth.uid()
        where q.id = question_id and q.active and q.target_gender = p.gender
      )
    )
    or exists (
      select 1 from public.contact_requests r
      join public.profiles owner_p on owner_p.id = user_id
      join public.qa_questions q on q.id = question_id
      where r.status = 'accepted'
        and ((r.sender_id = auth.uid() and r.recipient_id = user_id)
          or (r.recipient_id = auth.uid() and r.sender_id = user_id))
        and not public.is_blocked(r.sender_id, r.recipient_id)
        and q.active
        and q.target_gender = owner_p.gender
    )
  );

revoke insert, update, delete on public.qa_answers from public, anon, authenticated;
grant select on public.qa_answers to authenticated, service_role;

-- ---------- 4. Post-Q&A decisions table + RLS ----------
create table if not exists public.connection_decisions (
  connection_id uuid not null references public.contact_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice public.connection_decision_choice not null,
  decided_at timestamptz not null default now(),
  primary key (connection_id, user_id)
);

create index if not exists connection_decisions_conn_idx on public.connection_decisions(connection_id);
alter table public.connection_decisions enable row level security;

drop policy if exists "connection_decisions: participants read" on public.connection_decisions;
create policy "connection_decisions: participants read"
  on public.connection_decisions for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.contact_requests r
      where r.id = connection_id
        and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
        and not public.is_blocked(r.sender_id, r.recipient_id)
    )
  );

-- Writes strictly via save_connection_decision() security-definer RPC
revoke insert, update, delete on public.connection_decisions from public, anon, authenticated;
grant select on public.connection_decisions to authenticated, service_role;

-- ---------- 5. Helper functions ----------
create or replace function public.member_has_answered_all_qa(p_user_id uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gender_type;
  total_q int;
  answered_q int;
begin
  select p.gender into g from public.profiles p where p.id = p_user_id;
  if g is null then return false; end if;

  select count(*)::int into total_q
  from public.qa_questions q
  where q.active and q.target_gender = g;

  if total_q = 0 then return false; end if;

  select count(*)::int into answered_q
  from public.qa_questions q
  join public.qa_answers a on a.question_id = q.id and a.user_id = p_user_id
  where q.active
    and q.target_gender = g
    and a.answer_index >= 0
    and a.answer_index < jsonb_array_length(q.options);

  return answered_q = total_q;
end $$;
revoke execute on function public.member_has_answered_all_qa(uuid) from public, anon;
grant execute on function public.member_has_answered_all_qa(uuid) to authenticated, service_role;

create or replace function public.is_whatsapp_mutually_approved(a uuid, b uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if a is null or b is null then return false; end if;
  if a = b then return true; end if;
  if public.is_blocked(a, b) then return false; end if;

  return exists (
    select 1
    from public.contact_requests r
    join public.connection_decisions da
      on da.connection_id = r.id and da.user_id = a and da.choice = 'exchange_whatsapp'
    join public.connection_decisions db
      on db.connection_id = r.id and db.user_id = b and db.choice = 'exchange_whatsapp'
    where r.status = 'accepted'
      and ((r.sender_id = a and r.recipient_id = b) or (r.sender_id = b and r.recipient_id = a))
  );
end $$;
revoke execute on function public.is_whatsapp_mutually_approved(uuid, uuid) from public, anon;
grant execute on function public.is_whatsapp_mutually_approved(uuid, uuid) to authenticated, service_role;

-- ---------- 6. RPC: save one of my gender's answers ----------
create or replace function public.save_qa_answer(p_question_id smallint, p_answer_index smallint)
returns table(success boolean, error_msg text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_gender public.gender_type;
  q record;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('qa_answer', 60, 30);

  select p.gender into me_gender from public.profiles p where p.id = me;
  if me_gender is null then
    return query select false, 'Profile gender is required'::text;
    return;
  end if;

  select * into q from public.qa_questions where id = p_question_id and active;
  if not found then
    return query select false, 'Question not found'::text;
    return;
  end if;

  if q.target_gender is distinct from me_gender then
    return query select false, 'Question is not for your gender'::text;
    return;
  end if;

  if p_answer_index is null or p_answer_index < 0 or p_answer_index >= jsonb_array_length(q.options) then
    return query select false, 'Invalid answer choice'::text;
    return;
  end if;

  insert into public.qa_answers (user_id, question_id, answer_index)
  values (me, p_question_id, p_answer_index)
  on conflict (user_id, question_id)
  do update set answer_index = excluded.answer_index, answered_at = now();

  return query select true, null::text;
end $$;
revoke execute on function public.save_qa_answer(smallint, smallint) from public, anon;
grant execute on function public.save_qa_answer(smallint, smallint) to authenticated, service_role;

-- ---------- 7. RPC: get my own gender's questions + answers ----------
drop function if exists public.get_my_qa();
create or replace function public.get_my_qa()
returns table(
  question_id smallint,
  question_en text,
  question_ur text,
  options jsonb,
  sort smallint,
  target_gender public.gender_type,
  my_answer_index smallint
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  me_gender public.gender_type;
begin
  perform public.require_complete_profile();
  select p.gender into me_gender from public.profiles p where p.id = me;

  return query
  select q.id, q.question_en, q.question_ur, q.options, q.sort, q.target_gender, a.answer_index
  from public.qa_questions q
  left join public.qa_answers a on a.question_id = q.id and a.user_id = me
  where q.active
    and q.target_gender = me_gender
  order by q.sort;
end $$;
revoke execute on function public.get_my_qa() from public, anon;
grant execute on function public.get_my_qa() to authenticated, service_role;

-- ---------- 8. Remove legacy 033 RPC that exposed answers before acceptance ----------
drop function if exists public.get_connection_qa(uuid);

-- ---------- 9. RPC: full matchmaking state for an accepted (or closed) connection ----------
create or replace function public.get_connection_matchmaking(p_connection_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  other_user uuid;
  me_p record;
  other_p record;
  my_qs jsonb;
  their_qs jsonb;
  their_total int;
  their_answered int;
  my_done boolean;
  their_done boolean;
  my_c public.connection_decision_choice;
  their_c public.connection_decision_choice;
  mutual_wa boolean;
begin
  perform public.require_complete_profile();

  select cr.* into r
  from public.contact_requests cr
  where cr.id = p_connection_id
    and (cr.sender_id = me or cr.recipient_id = me);

  if not found then
    raise exception 'connection not found' using errcode = '42501';
  end if;

  if public.is_blocked(r.sender_id, r.recipient_id) then
    raise exception 'access blocked' using errcode = '42501';
  end if;

  other_user := case when r.sender_id = me then r.recipient_id else r.sender_id end;
  select p.id, p.full_name, p.gender, p.mobile into me_p from public.profiles p where p.id = me;
  select p.id, p.full_name, p.gender, p.mobile into other_p from public.profiles p where p.id = other_user;

  -- Closed interactions return respectful closed state with zero Q&A answers or numbers
  if r.status::text = 'closed' then
    return jsonb_build_object(
      'connection_id', r.id,
      'status', 'closed',
      'viewer_is_sender', (r.sender_id = me),
      'other_id', other_user,
      'other_name', public.masked_name(other_p.full_name),
      'my_gender', me_p.gender,
      'other_gender', other_p.gender,
      'my_questions', '[]'::jsonb,
      'their_questions', '[]'::jsonb,
      'their_total_questions', 0,
      'their_answered_count', 0,
      'my_answered_all', false,
      'their_answered_all', false,
      'both_answered', false,
      'my_choice', null,
      'their_choice', null,
      'mutual_whatsapp', false,
      'other_whatsapp', null,
      'my_whatsapp', null
    );
  end if;

  -- Answers are visible ONLY once a request is accepted
  if r.status <> 'accepted' then
    raise exception 'connection not accepted' using errcode = '42501';
  end if;

  -- Viewer's own gender questions (with current answers if answered)
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_en', q.question_en,
        'question_ur', q.question_ur,
        'options', q.options,
        'sort', q.sort,
        'answer_index', a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into my_qs
  from public.qa_questions q
  left join public.qa_answers a on a.question_id = q.id and a.user_id = me
  where q.active and q.target_gender = me_p.gender;

  -- Other member's answered gender questions ONLY (never unanswered or wrong-gender/placeholder questions)
  select count(*)::int into their_total
  from public.qa_questions q
  where q.active and q.target_gender = other_p.gender;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_en', q.question_en,
        'question_ur', q.question_ur,
        'options', q.options,
        'sort', q.sort,
        'answer_index', a.answer_index
      ) order by q.sort
    ),
    '[]'::jsonb
  ) into their_qs
  from public.qa_questions q
  join public.qa_answers a on a.question_id = q.id and a.user_id = other_user
  where q.active
    and q.target_gender = other_p.gender
    and a.answer_index >= 0
    and a.answer_index < jsonb_array_length(q.options);

  their_answered := jsonb_array_length(their_qs);
  my_done := public.member_has_answered_all_qa(me);
  their_done := public.member_has_answered_all_qa(other_user);

  select cd.choice into my_c
  from public.connection_decisions cd
  where cd.connection_id = p_connection_id and cd.user_id = me;

  select cd.choice into their_c
  from public.connection_decisions cd
  where cd.connection_id = p_connection_id and cd.user_id = other_user;

  mutual_wa := (my_c = 'exchange_whatsapp' and their_c = 'exchange_whatsapp');

  return jsonb_build_object(
    'connection_id', r.id,
    'status', r.status::text,
    'viewer_is_sender', (r.sender_id = me),
    'other_id', other_user,
    'other_name', other_p.full_name,
    'my_gender', me_p.gender,
    'other_gender', other_p.gender,
    'my_questions', my_qs,
    'their_questions', their_qs,
    'their_total_questions', their_total,
    'their_answered_count', their_answered,
    'my_answered_all', my_done,
    'their_answered_all', their_done,
    'both_answered', (my_done and their_done),
    'my_choice', my_c,
    'their_choice', case when mutual_wa then 'exchange_whatsapp' else null end,
    'mutual_whatsapp', mutual_wa,
    'other_whatsapp', case when mutual_wa then other_p.mobile else null end,
    'my_whatsapp', case when mutual_wa then me_p.mobile else null end
  );
end $$;
revoke execute on function public.get_connection_matchmaking(uuid) from public, anon;
grant execute on function public.get_connection_matchmaking(uuid) to authenticated, service_role;

-- ---------- 10. RPC: record a participant's post-Q&A decision ----------
create or replace function public.save_connection_decision(
  p_connection_id uuid,
  p_choice public.connection_decision_choice
)
returns table(
  success boolean,
  error_msg text,
  mutual_whatsapp boolean,
  other_whatsapp text,
  closed boolean
) language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r record;
  other_user uuid;
  both_exchange boolean := false;
  other_num text := null;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('qa_decision', 30, 10);

  if p_choice is null then
    return query select false, 'Invalid choice'::text, false, null::text, false;
    return;
  end if;

  select cr.* into r
  from public.contact_requests cr
  where cr.id = p_connection_id
    and (cr.sender_id = me or cr.recipient_id = me)
  for update;

  if not found then
    return query select false, 'Connection not found'::text, false, null::text, false;
    return;
  end if;

  if public.is_blocked(r.sender_id, r.recipient_id) then
    return query select false, 'Access blocked'::text, false, null::text, false;
    return;
  end if;

  if r.status::text = 'closed' or exists (
    select 1 from public.connection_decisions cd
    where cd.connection_id = p_connection_id and cd.choice = 'close'
  ) then
    return query select false, 'This interaction is already closed'::text, false, null::text, true;
    return;
  end if;

  if r.status <> 'accepted' then
    return query select false, 'Connection must be accepted first'::text, false, null::text, false;
    return;
  end if;

  if not (public.member_has_answered_all_qa(r.sender_id) and public.member_has_answered_all_qa(r.recipient_id)) then
    return query select false, 'Both members must complete their compatibility questions first'::text, false, null::text, false;
    return;
  end if;

  other_user := case when r.sender_id = me then r.recipient_id else r.sender_id end;

  insert into public.connection_decisions (connection_id, user_id, choice, decided_at)
  values (p_connection_id, me, p_choice, now())
  on conflict (connection_id, user_id)
  do update set choice = excluded.choice, decided_at = now();

  if p_choice = 'close' then
    update public.contact_requests
    set status = 'closed'::public.request_status,
        responded_at = coalesce(responded_at, now())
    where id = p_connection_id;

    insert into public.events (user_id, event_type, target_id, meta)
    values (me, 'connection.closed', p_connection_id, jsonb_build_object('other_id', other_user));

    return query select true, null::text, false, null::text, true;
    return;
  end if;

  insert into public.events (user_id, event_type, target_id, meta)
  values (me, 'connection.decision.' || p_choice::text, p_connection_id, jsonb_build_object('other_id', other_user));

  both_exchange := (
    p_choice = 'exchange_whatsapp'
    and exists (
      select 1 from public.connection_decisions cd
      where cd.connection_id = p_connection_id
        and cd.user_id = other_user
        and cd.choice = 'exchange_whatsapp'
    )
  );

  if both_exchange then
    select p.mobile into other_num from public.profiles p where p.id = other_user;
  end if;

  return query select true, null::text, both_exchange, other_num, false;
end $$;
revoke execute on function public.save_connection_decision(uuid, public.connection_decision_choice) from public, anon;
grant execute on function public.save_connection_decision(uuid, public.connection_decision_choice) to authenticated, service_role;

-- ---------- 11. Enforce sender's gender Q&A completion before sending request ----------
create or replace function public.send_contact_request(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); rid uuid;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('contact_request', 10, 2);
  if p_recipient = me then raise exception 'cannot request yourself'; end if;
  if public.is_blocked(me, p_recipient) or not public.is_visible_member(p_recipient) then raise exception 'not available'; end if;
  if not public.member_has_answered_all_qa(me) then
    raise exception 'answer compatibility questions first';
  end if;
  if exists (select 1 from public.contact_requests where
      (sender_id = me and recipient_id = p_recipient) or (sender_id = p_recipient and recipient_id = me)) then
    raise exception 'request already exists';
  end if;
  insert into public.contact_requests (sender_id, recipient_id) values (me, p_recipient) returning id into rid;
  insert into public.events (user_id, event_type, target_id) values (me, 'contact_request.sent', p_recipient);
  return rid;
end $$;
revoke execute on function public.send_contact_request(uuid) from public, anon;
grant execute on function public.send_contact_request(uuid) to authenticated, service_role;

-- ---------- 12. Gate mobile/WhatsApp on member_profile until mutual consent ----------
create or replace function public.member_profile(p_id uuid)
returns table(
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender public.gender_type,
  religion text, sect text, marital_status text, height_cm smallint,
  education text, profession text, comments text, bio text,
  photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status public.request_status, request_outgoing boolean
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  ok boolean;
  wa_ok boolean;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;
  ok := public.is_connected(me, p_id);
  wa_ok := public.is_whatsapp_mutually_approved(me, p_id);
  return query
  select p.id, public.masked_name(p.full_name),
         case when ok then p.full_name end,
         case when wa_ok then p.mobile end,
         case when ok then p.email end,
         p.city, coalesce(p.current_city_abroad, p.city), p.area,
         extract(year from age(p.date_of_birth))::int, p.gender,
         p.religion, p.sect, p.marital_status, p.height_cm, p.education, p.profession,
         p.comments, p.bio,
         array(select ph.url from public.profile_photos ph where ph.user_id = p.id and ph.moderation = 'approved' order by ph.is_primary desc, ph.sort_order),
         p.photo_privacy, ok, r.id, r.status, r.sender_id = me
  from public.profiles p
  left join lateral (
    select cr.* from public.contact_requests cr
    where (cr.sender_id = me and cr.recipient_id = p.id) or (cr.sender_id = p.id and cr.recipient_id = me)
    order by cr.created_at desc limit 1
  ) r on true
  where p.id = p_id and p.is_complete and (p.role = 'member' or p.id = me)
    and (p.is_visible or ok or p.id = me)
    and (p.status = 'active' or p.id = me);
end $$;
revoke execute on function public.member_profile(uuid) from public, anon;
grant execute on function public.member_profile(uuid) to authenticated, service_role;
