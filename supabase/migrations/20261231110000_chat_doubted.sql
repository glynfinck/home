-- =============================================================================
-- A few answers a day for people the captcha takes for a bot.
--
-- Company networks often pass everything through a proxy that hides what the
-- captcha looks at, so it can be wrong about somebody at work. A question it
-- doubts is answered all the same while there is room: a number for each
-- address, a number for everyone, and an amount of money, all a day. Past that
-- it is refused as before. Every other limit (ask_chat) has already passed.
--
-- `doubted` marks the ones that were let through, for the admin's list.
-- =============================================================================

alter table public.chat_questions add column doubted boolean not null default false;

create function public.answer_doubted(
  p_id uuid,
  p_per_asker integer,
  p_per_day integer,
  p_day_spend numeric
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_today timestamptz := date_trunc('day', now(), 'UTC');
  v_asker text;
  v_from_asker integer;
  v_today_count integer;
  v_today_cost numeric;
begin
  -- The same lock as ask_chat, so two at once can't both take the last place.
  perform pg_advisory_xact_lock(hashtext('public.ask_chat'));

  select q.asker into v_asker from public.chat_questions q where q.id = p_id and q.outcome = 'asked';
  if v_asker is null then
    return false;
  end if;

  select
    count(*) filter (where q.asker = v_asker),
    count(*),
    coalesce(sum(q.cost), 0)
  into v_from_asker, v_today_count, v_today_cost
  from public.chat_questions q
  where q.doubted and q.asked_at >= v_today and q.id <> p_id;

  if v_from_asker >= p_per_asker or v_today_count >= p_per_day or v_today_cost >= p_day_spend then
    return false;
  end if;

  update public.chat_questions q set doubted = true where q.id = p_id;
  return true;
end;
$$;

revoke all on function public.answer_doubted(uuid, integer, integer, numeric) from public, anon, authenticated;
grant execute on function public.answer_doubted(uuid, integer, integer, numeric) to service_role;
