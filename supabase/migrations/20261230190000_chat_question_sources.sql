-- =============================================================================
-- Where each question to the chat came from, next to what was asked.
--
-- A question now carries what a page view does (page_views): the site or share
-- link that brought the visitor, their country and the kind of device, and the
-- same `visitor` id, so the pages someone read before asking can be found. The
-- id is a scramble that changes every day, and no address is stored.
--
-- Also here, so that the list holds everything that was asked:
-- - Questions are kept for a year. They went after 30 days. The money limit
--   still looks at the last 30.
-- - A question refused by a limit is kept too, as 'limit', with which one. A
--   few a day for each visitor, and 100 in all, so a flood can't fill the
--   table. They cost nothing and count towards nothing.
-- - `mine` marks Glyn's own, which the numbers leave out.
-- - `unsure` marks an answer that said the site doesn't have it (`::unknown`,
--   lib/chat/pieces.ts).
-- =============================================================================

alter table public.chat_questions
  add column visitor text,
  add column referrer text,
  add column ref_code text,
  add column country text,
  add column device text check (device in ('mobile', 'desktop')),
  add column mine boolean not null default false,
  add column over_limit text,
  add column unsure boolean not null
    generated always as (coalesce(answer ~ '(^|\n)::unknown', false)) stored;

alter table public.chat_questions drop constraint chat_questions_outcome_check;
alter table public.chat_questions add constraint chat_questions_outcome_check
  check (outcome in ('asked', 'answered', 'stopped', 'failed', 'bot', 'limit'));

-- Until now the chat has only been open to the admin.
update public.chat_questions set mine = true;

create index page_views_visitor_idx on public.page_views (visitor, created_at);

-- The new arguments have defaults, so the app that is live while this runs can
-- go on calling it without.
drop function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric, integer);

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
  p_per_minute integer default 10,
  p_visitor text default null,
  p_country text default null,
  p_device text default null,
  p_mine boolean default false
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
  v_refused_asker integer;
  v_refused integer;
  v_referrer text;
  v_ref_code text;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('public.ask_chat'));

  delete from public.chat_questions q where q.asked_at < now() - interval '1 year';

  select
    count(*) filter (where q.outcome <> 'limit' and q.conversation_id = p_conversation),
    count(*) filter (where q.outcome <> 'limit' and q.asker = p_asker and q.asked_at >= v_today),
    count(*) filter (where q.outcome <> 'limit' and q.asker = p_asker and q.asked_at > now() - interval '1 minute'),
    count(*) filter (where q.outcome not in ('limit', 'bot') and q.asked_at >= v_today),
    coalesce(sum(q.cost) filter (where q.asked_at >= v_today), 0),
    coalesce(sum(q.cost), 0),
    count(*) filter (where q.outcome = 'limit' and q.asker = p_asker and q.asked_at >= v_today),
    count(*) filter (where q.outcome = 'limit' and q.asked_at >= v_today)
  into v_in_conversation, v_from_asker, v_this_minute, v_today_count, v_today_cost, v_month_cost,
    v_refused_asker, v_refused
  from public.chat_questions q
  where q.asked_at > now() - interval '30 days';

  over_limit := case
    when v_month_cost + p_reserve > p_month_spend then 'month'
    when v_today_cost + p_reserve > p_day_spend then 'day'
    when v_today_count >= p_per_day then 'day'
    when v_from_asker >= p_per_asker then 'asker'
    when v_in_conversation >= p_per_conversation then 'conversation'
    when v_this_minute >= p_per_minute then 'busy'
  end;

  if over_limit is null or (v_refused_asker < 3 and v_refused < 100) then
    -- How they arrived today, from the page view that says so.
    select v.referrer, v.ref_code
    into v_referrer, v_ref_code
    from public.page_views v
    where v.visitor = p_visitor and (v.referrer is not null or v.ref_code is not null)
    order by v.created_at desc
    limit 1;

    insert into public.chat_questions as q
      (conversation_id, asker, page, question, model, cost, outcome, over_limit,
       visitor, referrer, ref_code, country, device, mine)
    values
      (p_conversation, p_asker, p_page, p_question, p_model,
       case when over_limit is null then p_reserve else 0 end,
       case when over_limit is null then 'asked' else 'limit' end,
       over_limit, p_visitor, v_referrer, v_ref_code, p_country, p_device, p_mine)
    returning q.id into v_id;
  end if;

  -- An id is the go-ahead to answer, so a refused question doesn't get one.
  if over_limit is null then
    question_id := v_id;
  end if;

  return next;
end;
$$;

revoke all on function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric, integer, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.ask_chat(uuid, text, text, text, text, numeric, integer, integer, integer, numeric, numeric, integer, text, text, text, boolean)
  to service_role;
