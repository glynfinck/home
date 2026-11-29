-- Bot-tagged downloads.
--
-- Downloads were counted for every request, so crawlers, scrapers and link
-- scanners inflated the numbers. Rows are now tagged rather than dropped:
-- `flag` is null for what looks like a person, otherwise why it doesn't.
--   agent    - the user agent is a bot, crawler, script or link preview
--   referrer - a forged referrer: a bare "https://glyn.dev" (no browser sends
--              an origin without a path for a same-site click) or the
--              download URL itself
--   burst    - the third or later download of one file inside 60 seconds
--   self     - the site owner's own browser (the gf_self cookie)
-- Nothing is blocked: crawlers such as Google Scholar still get the PDF.

alter table public.paper_downloads add column flag text;
alter table public.resume_downloads add column flag text;

alter table public.paper_downloads
  add constraint paper_downloads_flag_check
  check (flag in ('agent', 'referrer', 'burst', 'self'));
alter table public.resume_downloads
  add constraint resume_downloads_flag_check
  check (flag in ('agent', 'referrer', 'burst', 'self'));

-- Backfill what the old rows can still tell us (no user agent was stored).
update public.paper_downloads
set flag = 'referrer'
where referrer ~ '^https?://(www\.)?glyn\.dev$'
   or referrer like '%/api/download/%';

update public.resume_downloads
set flag = 'referrer'
where referrer ~ '^https?://(www\.)?glyn\.dev$'
   or referrer like '%/api/resume%';

update public.paper_downloads d
set flag = 'burst'
where d.flag is null
  and (
    select count(*) from public.paper_downloads o
    where o.paper_id = d.paper_id
      and o.downloaded_at > d.downloaded_at - interval '60 seconds'
      and o.downloaded_at <= d.downloaded_at
  ) >= 3;

-- The public count is people only.
update public.research_papers p
set download_count = (
  select count(*) from public.paper_downloads d
  where d.paper_id = p.id and d.flag is null
);

-- ---------------------------------------------------------------------------
-- Logging RPCs gain p_flag
-- ---------------------------------------------------------------------------

drop function public.log_paper_download(text, text, text);
drop function public.log_resume_download(text, text);

create function public.log_paper_download(
  paper_slug text,
  p_referrer text default null,
  p_country text default null,
  p_flag text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_paper_id uuid;
  v_flag text := p_flag;
begin
  select id into v_paper_id
  from public.research_papers
  where slug = paper_slug and status = 'published';

  if v_paper_id is null then
    return;
  end if;

  if v_flag is null and (
    select count(*) from public.paper_downloads
    where paper_id = v_paper_id
      and downloaded_at > now() - interval '60 seconds'
  ) >= 2 then
    v_flag := 'burst';
  end if;

  insert into public.paper_downloads (paper_id, user_id, referrer, country, flag)
  values (v_paper_id, auth.uid(), p_referrer, p_country, v_flag);

  if v_flag is null then
    update public.research_papers
    set download_count = download_count + 1
    where id = v_paper_id;
  end if;
end;
$$;

create function public.log_resume_download(
  p_referrer text default null,
  p_country text default null,
  p_flag text default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.resume_downloads (user_id, referrer, country, flag)
  values (
    auth.uid(),
    p_referrer,
    p_country,
    coalesce(
      p_flag,
      case when (
        select count(*) from public.resume_downloads
        where downloaded_at > now() - interval '60 seconds'
      ) >= 2 then 'burst' end
    )
  );
$$;

revoke all on function public.log_paper_download(text, text, text, text) from public;
revoke all on function public.log_resume_download(text, text, text) from public;

grant execute on function public.log_paper_download(text, text, text, text)
  to anon, authenticated;
grant execute on function public.log_resume_download(text, text, text)
  to anon, authenticated;
