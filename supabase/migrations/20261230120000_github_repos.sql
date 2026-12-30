-- =============================================================================
-- The public GitHub repositories the visitor chat may read.
--
-- Once an hour the site asks GitHub, without signing in, which repositories a
-- few accounts have (app/api/check-github), and keeps each one's README and
-- the list of its files here. Asked that way GitHub only ever names public
-- ones. One that is deleted or made private goes from here at the next check.
-- The files themselves aren't kept: the chat opens the few it needs.
-- =============================================================================

create table public.github_repos (
  full_name text primary key check (full_name ~ '^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$'),
  description text not null default '',
  language text,
  topics text[] not null default '{}',
  archived boolean not null default false,
  -- Not one of the accounts' own: a published record or project links to it.
  linked boolean not null default false,
  created_at timestamptz not null,
  pushed_at timestamptz not null,
  -- What the README and the files are copied from.
  commit_sha text not null check (commit_sha ~ '^[0-9a-f]{40}$'),
  readme text not null default '',
  -- What is at the top of it, in a line.
  layout text not null default '',
  -- The paths the chat may open: text a person would read, and no secrets.
  files text[] not null default '{}',
  copied_at timestamptz not null default now()
);

-- One row, for when the check last ran and what went wrong. The address that
-- starts it is public, and whoever moves `started_at` on is the one who runs
-- it, so it runs once an hour however often it is called.
create table public.github_sync (
  id boolean primary key default true check (id),
  started_at timestamptz not null default 'epoch',
  finished_at timestamptz,
  problem text
);
insert into public.github_sync default values;

alter table public.github_repos enable row level security;
alter table public.github_sync enable row level security;

create policy "Admins read github repos"
  on public.github_repos for select
  to authenticated
  using ((select public.is_admin()));

create policy "Admins read github sync"
  on public.github_sync for select
  to authenticated
  using ((select public.is_admin()));
