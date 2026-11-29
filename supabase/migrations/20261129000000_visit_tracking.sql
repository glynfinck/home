-- Visit tracking and share links.
--
-- page_views: one row per page a person opens on the public site. No cookie
-- and no stored IP: `visitor` is a hash of (day, secret, IP, user agent)
-- computed in the app, so the same person counts once per day and can't be
-- followed from one day to the next. Bots and the site owner are dropped
-- before anything is written.
--
-- share_links: short tagged links (/r/<code>) that redirect to a page with
-- ?ref=<code>, so a link posted on LinkedIn or sent to one recruiter shows
-- up in the analytics as its own source.

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  target_path text not null check (target_path ~ '^/[^/]'  or target_path = '/'),
  label text not null check (length(trim(label)) > 0),
  clicks integer not null default 0,
  last_clicked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.page_views (
  id bigint generated always as identity primary key,
  path text not null,
  visitor text not null,
  referrer text,
  ref_code text,
  country text,
  device text check (device in ('mobile', 'desktop')),
  created_at timestamptz not null default now()
);

create index page_views_created_at_idx on public.page_views (created_at desc);
create index page_views_ref_code_idx on public.page_views (ref_code) where ref_code is not null;

alter table public.share_links enable row level security;
alter table public.page_views enable row level security;

create policy "Admins manage share links"
  on public.share_links for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins view page views"
  on public.page_views for select
  to authenticated
  using ((select public.is_admin()));

-- Writes come from the app's service-role client only (the /api/visit
-- beacon and the /r/<code> redirect).
revoke all on public.share_links from public, anon, authenticated;
revoke all on public.page_views from public, anon, authenticated;
grant select, insert, update, delete on public.share_links to authenticated;
grant select on public.page_views to authenticated;
grant all on public.share_links to service_role;
grant all on public.page_views to service_role;
grant usage, select on sequence public.page_views_id_seq to service_role;

-- Counts a click and returns where the link goes, in one round trip.
create function public.open_share_link(p_code text)
returns text
language sql
security definer
set search_path = public
as $$
  update public.share_links
  set clicks = clicks + 1, last_clicked_at = now()
  where code = lower(p_code)
  returning target_path;
$$;

revoke all on function public.open_share_link(text) from public, anon, authenticated;
grant execute on function public.open_share_link(text) to service_role;
