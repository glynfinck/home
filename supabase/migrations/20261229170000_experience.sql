-- =============================================================================
-- Experience: one row per thing Glyn could be asked about in an interview. A
-- job, a project, a big improvement at work, a competition, a degree.
--
-- It is a fourth kind of content beside projects, posts and papers, for what
-- has no page of its own as well as for what does: a record can point at a
-- project, paper or post and borrow its links and stack.
--
--   experience_kinds     what sort of thing a record is, and which parts its
--                        story has. Rows, not an enum, so a new kind ("talk",
--                        "volunteering") needs no code.
--   experience           the records.
--   experience_evidence  links outside the site that back a record up.
--
-- Where a record sits on the page is never stored: lib/experience-graph.ts
-- works it out from kind, date and parent_id.
--
-- Tables made after 20261201000000_api_only start closed to the browser's
-- roles; row level security stays on behind that, as on every other table.
-- =============================================================================

create table public.experience_kinds (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  -- Jobs and degrees: the main line other records branch off.
  career boolean not null default false,
  -- [{ "key", "label", "type": "text" | "change" }], in the order they show.
  -- A record's story points at the key, so a label can be reworded freely.
  parts jsonb not null default '[]' check (jsonb_typeof(parts) = 'array'),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.experience (
  id uuid primary key default gen_random_uuid(),
  -- The record's own address on the page: /experience#slug
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null
    references public.experience_kinds (slug) on update cascade on delete restrict,
  title text not null,
  -- One line that says what it was.
  summary text not null,
  organisation text,
  -- '2026-07', or '2026' when the month isn't known. When it started for a
  -- career kind, when it finished for the rest.
  date text not null check (date ~ '^(19|20)[0-9]{2}(-(0[1-9]|1[0-2]))?$'),
  -- When a career kind ended. Empty means it is current, or not worth saying.
  ended text check (ended ~ '^(19|20)[0-9]{2}(-(0[1-9]|1[0-2]))?$'),
  -- The job or degree it happened at. Nothing: in his own time. A record that
  -- others sit under can't be deleted until they are moved.
  parent_id uuid references public.experience (id) on delete restrict,
  -- [{ "part", "text", "changes": [{ "before", "after" }] }]
  story jsonb not null default '[]' check (jsonb_typeof(story) = 'array'),
  -- How many people did it, him included, so nobody reads a team's work as his.
  team_size int check (team_size between 1 and 10000),
  -- Up to four short figures, as research_papers.highlights.
  highlights jsonb not null default '[]' check (jsonb_typeof(highlights) = 'array'),
  tech_stack text[] not null default '{}',
  topics text[] not null default '{}',
  -- Other words people would type for this ("KX", "time-series database").
  keywords text[] not null default '{}',
  -- The page that tells it at length, whose links and stack it borrows.
  project_id uuid references public.projects (id) on delete set null,
  paper_id uuid references public.research_papers (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  status public.content_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint experience_not_its_own_parent check (parent_id <> id)
);

create index experience_status_idx on public.experience (status);
create index experience_kind_idx on public.experience (kind);
create index experience_parent_idx on public.experience (parent_id);
create index experience_project_idx on public.experience (project_id);
create index experience_paper_idx on public.experience (paper_id);
create index experience_post_idx on public.experience (post_id);

create table public.experience_evidence (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.experience (id) on delete cascade,
  -- What the link is, in a word or two: "code", "results page".
  label text not null,
  url text not null check (url ~ '^https?://'),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (experience_id, url)
);

create trigger set_experience_kinds_updated_at
  before update on public.experience_kinds
  for each row execute function public.set_updated_at();

create trigger set_experience_updated_at
  before update on public.experience
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.experience_kinds enable row level security;
alter table public.experience enable row level security;
alter table public.experience_evidence enable row level security;

create policy "Experience kinds are viewable by everyone"
  on public.experience_kinds for select
  using (true);

create policy "Admins manage experience kinds"
  on public.experience_kinds for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Published experience is viewable by everyone"
  on public.experience for select
  using (status = 'published');

create policy "Admins manage experience"
  on public.experience for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Evidence for published experience is viewable by everyone"
  on public.experience_evidence for select
  using (
    exists (
      select 1 from public.experience e
      where e.id = experience_id and e.status = 'published'
    )
  );

create policy "Admins manage experience evidence"
  on public.experience_evidence for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- An edit made outside the admin refreshes the site too
-- (20261129190000_revalidate_on_change)
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['experience_kinds', 'experience', 'experience_evidence'] loop
    execute format(
      'create trigger revalidate_site
         after insert or update or delete or truncate on public.%I
         for each statement execute function private.notify_site_revalidate()',
      t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- The seven kinds to start with
-- ---------------------------------------------------------------------------

insert into public.experience_kinds (slug, name, career, sort_order, parts) values
  ('role', 'Job', true, 1, '[
    {"key": "the-job", "label": "the job", "type": "text"},
    {"key": "day-to-day", "label": "day to day", "type": "text"}
  ]'),
  ('project', 'Project', false, 2, '[
    {"key": "what-it-is", "label": "what it is", "type": "text"},
    {"key": "what-i-did", "label": "what I did", "type": "text"},
    {"key": "what-changed", "label": "what changed", "type": "change"},
    {"key": "my-part", "label": "my part", "type": "text"}
  ]'),
  ('improvement', 'Improvement', false, 3, '[
    {"key": "problem", "label": "problem", "type": "text"},
    {"key": "what-i-did", "label": "what I did", "type": "text"},
    {"key": "what-changed", "label": "what changed", "type": "change"},
    {"key": "my-part", "label": "my part", "type": "text"}
  ]'),
  ('competition', 'Competition', false, 4, '[
    {"key": "the-brief", "label": "the brief", "type": "text"},
    {"key": "what-we-built", "label": "what we built", "type": "text"},
    {"key": "how-it-went", "label": "how it went", "type": "text"},
    {"key": "my-part", "label": "my part", "type": "text"}
  ]'),
  ('research', 'Research', false, 5, '[
    {"key": "question", "label": "question", "type": "text"},
    {"key": "what-i-did", "label": "what I did", "type": "text"},
    {"key": "what-i-found", "label": "what I found", "type": "text"}
  ]'),
  ('education', 'Education', true, 6, '[
    {"key": "what-i-studied", "label": "what I studied", "type": "text"},
    {"key": "worth-knowing", "label": "worth knowing", "type": "text"}
  ]'),
  ('award', 'Award', false, 7, '[
    {"key": "what-it-was-for", "label": "what it was for", "type": "text"}
  ]');
