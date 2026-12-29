-- =============================================================================
-- What visitors ask the chat, and the counts that stop anyone running up the
-- bill.
--
-- Every question takes a row here before the AI is called (ask_chat), and the
-- row carries what the answer cost. So one table is the daily count for an
-- address and for the site, the money spent, and the conversation itself: the
-- app reads earlier turns back from here and never takes them from the
-- browser, which could make up a long one.
--
-- Rows go after 30 days. No address is stored: `asker` is a scrambled id that
-- changes every day (lib/chat/limits.ts), like the visit counts'.
-- =============================================================================

create table public.chat_questions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  asker text not null,
  -- The page it was asked from.
  page text not null default '/',
  question text not null check (char_length(question) between 1 and 2000),
  answer text,
  -- What the chat looked at to answer, by id: experience/jonz, projects/jonz.
  opened text[] not null default '{}',
  -- asked: still being answered, or cut off before it could say.
  outcome text not null default 'asked'
    check (outcome in ('asked', 'answered', 'stopped', 'failed')),
  model text not null,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  -- Dollars. Starts as the most an answer can cost, so questions asked at the
  -- same moment can't all fit under the last cent, and an answer that never
  -- reports back still counts.
  cost numeric(10, 6) not null check (cost >= 0),
  asked_at timestamptz not null default now(),
  answered_at timestamptz
);

create index chat_questions_asked_at_idx on public.chat_questions (asked_at desc);
create index chat_questions_conversation_idx on public.chat_questions (conversation_id, asked_at);
create index chat_questions_asker_idx on public.chat_questions (asker, asked_at);

alter table public.chat_questions enable row level security;

create policy "Admins manage chat questions"
  on public.chat_questions for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Takes a question, or says which limit it is over. One at a time, so two at
-- once can't both be the last one allowed. Days are UTC days, and a month is
-- the last 30 days.
-- ---------------------------------------------------------------------------

create function public.ask_chat(
  p_conversation uuid,
  p_asker text,
  p_page text,
  p_question text,
  p_model text,
  p_reserve numeric,
  p_per_conversation integer,
  p_per_asker integer,
  p_per_day integer,
  p_day_spend numeric,
  p_month_spend numeric
)
returns table (question_id uuid, over_limit text)
language plpgsql
set search_path = ''
as $$
declare
  v_today timestamptz := date_trunc('day', now(), 'UTC');
  v_in_conversation integer;
  v_from_asker integer;
  v_today_count integer;
  v_today_cost numeric;
  v_month_cost numeric;
begin
  perform pg_advisory_xact_lock(hashtext('public.ask_chat'));

  delete from public.chat_questions q where q.asked_at < now() - interval '30 days';

  select
    count(*) filter (where q.conversation_id = p_conversation),
    count(*) filter (where q.asker = p_asker and q.asked_at >= v_today),
    count(*) filter (where q.asked_at >= v_today),
    coalesce(sum(q.cost) filter (where q.asked_at >= v_today), 0),
    coalesce(sum(q.cost), 0)
  into v_in_conversation, v_from_asker, v_today_count, v_today_cost, v_month_cost
  from public.chat_questions q;

  over_limit := case
    when v_month_cost + p_reserve > p_month_spend then 'month'
    when v_today_cost + p_reserve > p_day_spend then 'day'
    when v_today_count >= p_per_day then 'day'
    when v_from_asker >= p_per_asker then 'asker'
    when v_in_conversation >= p_per_conversation then 'conversation'
  end;

  if over_limit is null then
    insert into public.chat_questions (conversation_id, asker, page, question, model, cost)
    values (p_conversation, p_asker, p_page, p_question, p_model, p_reserve)
    returning id into question_id;
  end if;

  return next;
end;
$$;

revoke all on function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric)
  to service_role;
