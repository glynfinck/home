-- =============================================================================
-- Named branches of experience: records that belong together over the years
-- though they sit under no job, and the job or degree they led to. "Learning
-- to program" starts with a course during one degree, carries on beside the
-- next, and merges into the first job in software.
--
--   experience_branches   a name, and what the branch led to.
--   experience.branch_id  the branch a record is on.
--
-- As before, nothing about position is stored. Where a branch leaves the
-- career line and which rows its line goes past come from its records' dates
-- (lib/experience-graph.ts), so a branch says only what is true of it.
-- =============================================================================

create table public.experience_branches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  -- The job or degree it merges into. Nothing: it hasn't led to one.
  merged_into uuid references public.experience (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Taking a branch away leaves its records, back in his own time.
alter table public.experience
  add column branch_id uuid references public.experience_branches (id) on delete set null,
  -- A record is in one place. What sits under a record is on that one's branch.
  add constraint experience_under_or_on_a_branch check (parent_id is null or branch_id is null);

create index experience_branch_idx on public.experience (branch_id);
create index experience_branches_merged_into_idx on public.experience_branches (merged_into);

create trigger set_experience_branches_updated_at
  before update on public.experience_branches
  for each row execute function public.set_updated_at();

create trigger revalidate_site
  after insert or update or delete or truncate on public.experience_branches
  for each statement execute function private.notify_site_revalidate();

alter table public.experience_branches enable row level security;

create policy "Branches with published experience are viewable by everyone"
  on public.experience_branches for select
  using (
    exists (
      select 1 from public.experience e
      where e.branch_id = experience_branches.id and e.status = 'published'
    )
  );

create policy "Admins manage experience branches"
  on public.experience_branches for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- The graph editor saves everything that moved at once, or nothing: a branch
-- without its records, or records without their branch, would draw a page
-- nobody asked for. Only the app's service role can call it.
-- ---------------------------------------------------------------------------

create function public.connect_experience(p_branches jsonb, p_records jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Two branches can trade names, and two records can trade places, so what
  -- changes lets go of the old value before anything takes a new one.
  update public.experience_branches b
  set name = b.id::text
  from jsonb_to_recordset(p_branches) as given (id uuid, name text)
  where b.id = given.id and b.name <> given.name;

  insert into public.experience_branches (id, name, merged_into)
  select given.id, given.name, given.merged_into
  from jsonb_to_recordset(p_branches) as given (id uuid, name text, merged_into uuid)
  on conflict (id) do update
    set name = excluded.name, merged_into = excluded.merged_into;

  update public.experience e
  set parent_id = null, branch_id = null
  from jsonb_to_recordset(p_records) as given (id uuid)
  where e.id = given.id;

  update public.experience e
  set parent_id = given.parent_id, branch_id = given.branch_id
  from jsonb_to_recordset(p_records) as given (id uuid, parent_id uuid, branch_id uuid)
  where e.id = given.id;

  -- A branch is its records. With none left there is nothing to draw.
  delete from public.experience_branches b
  where not exists (select 1 from public.experience e where e.branch_id = b.id);
end;
$$;

-- Said here because a function starts out callable by everyone: a schema's
-- default privileges can't take that away.
revoke all on function public.connect_experience(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.connect_experience(jsonb, jsonb) to service_role;
