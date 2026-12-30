-- =============================================================================
-- A limit on how fast one visitor may ask, beside the ones on how much.
--
-- ask_chat counts the visitor's questions of the last 60 seconds with the
-- rest, under the same lock, and answers 'busy' when there are too many. It
-- is the last limit looked at: one that lasts longer is the better answer.
-- The new argument has a default, so the app that is live while this runs can
-- go on calling it without.
-- =============================================================================

drop function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric);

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
    count(*) filter (where q.asked_at >= v_today),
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

revoke all on function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric, integer)
  from public, anon, authenticated;
grant execute on function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric, integer)
  to service_role;
