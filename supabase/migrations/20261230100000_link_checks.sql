-- =============================================================================
-- Whether the links that back a record up still open.
--
-- Once a day the site opens every outside proof link (app/api/check-links) and
-- keeps the answer here, one row for each address. A link that has failed since
-- the day before is broken: it stops counting as proof until it opens again.
-- One bad day isn't enough, because sites have those.
-- =============================================================================

create table public.link_checks (
  url text primary key check (url ~ '^https?://'),
  -- What it answered, or null when nothing did.
  status integer,
  checked_at timestamptz not null default now(),
  -- The first of the checks in a row that failed. Null while it opens.
  failing_since timestamptz check (failing_since <= checked_at),
  -- 20 hours and not 24: a daily job doesn't run at the same second each day.
  broken boolean not null generated always as (
    failing_since is not null and checked_at - failing_since >= interval '20 hours'
  ) stored
);

-- One row for each day the check ran. The address that starts it is public, and
-- only one caller can add a day, so it runs once however often it is called.
create table public.link_check_days (
  day date primary key default (now() at time zone 'utc')::date
);

alter table public.link_checks enable row level security;
alter table public.link_check_days enable row level security;

create policy "Admins read link checks"
  on public.link_checks for select
  to authenticated
  using ((select public.is_admin()));

create policy "Admins read link check days"
  on public.link_check_days for select
  to authenticated
  using ((select public.is_admin()));
