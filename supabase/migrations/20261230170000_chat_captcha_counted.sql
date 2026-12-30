-- =============================================================================
-- Questions the captcha stops are counted too.
--
-- Each look by the captcha costs money, so a question takes its row first and
-- is looked at after. One it stops is marked 'bot'. It still counts against the
-- address it came from, which bounds what one address can cost, and against
-- the day's money, but not against the whole site's number of questions: a bot
-- can't use up everyone else's.
-- =============================================================================

alter table public.chat_questions drop constraint chat_questions_outcome_check;
alter table public.chat_questions add constraint chat_questions_outcome_check
  check (outcome in ('asked', 'answered', 'stopped', 'failed', 'bot'));

create or replace function public.ask_chat(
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
  p_month_spend numeric,
  p_per_minute integer default 10
)
returns table (question_id uuid, over_limit text)
language plpgsql
set search_path = ''
as $$
declare
  v_today timestamptz := date_trunc('day', now(), 'UTC');
  v_in_conversation integer;
  v_from_asker integer;
  v_this_minute integer;
  v_today_count integer;
  v_today_cost numeric;
  v_month_cost numeric;
begin
  perform pg_advisory_xact_lock(hashtext('public.ask_chat'));

  delete from public.chat_questions q where q.asked_at < now() - interval '30 days';

  select
    count(*) filter (where q.conversation_id = p_conversation),
    count(*) filter (where q.asker = p_asker and q.asked_at >= v_today),
    count(*) filter (where q.asker = p_asker and q.asked_at > now() - interval '1 minute'),
    count(*) filter (where q.asked_at >= v_today and q.outcome <> 'bot'),
    coalesce(sum(q.cost) filter (where q.asked_at >= v_today), 0),
    coalesce(sum(q.cost), 0)
  into v_in_conversation, v_from_asker, v_this_minute, v_today_count, v_today_cost, v_month_cost
  from public.chat_questions q;

  over_limit := case
    when v_month_cost + p_reserve > p_month_spend then 'month'
    when v_today_cost + p_reserve > p_day_spend then 'day'
    when v_today_count >= p_per_day then 'day'
    when v_from_asker >= p_per_asker then 'asker'
    when v_in_conversation >= p_per_conversation then 'conversation'
    when v_this_minute >= p_per_minute then 'busy'
  end;

  if over_limit is null then
    insert into public.chat_questions (conversation_id, asker, page, question, model, cost)
    values (p_conversation, p_asker, p_page, p_question, p_model, p_reserve)
    returning id into question_id;
  end if;

  return next;
end;
$$;
