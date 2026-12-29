-- =============================================================================
-- A branch can break off from another branch, not only from the career line,
-- and then lead to something on that branch, on another one, or on the career
-- line itself.
--
--   experience_branches.split_from   the branch it broke off from. Nothing:
--                                    the career line.
--
-- Where along that branch it leaves comes from its oldest record's date, as
-- before. merged_into could already name any record, so it stays as it is.
-- =============================================================================

alter table public.experience_branches
  -- A branch that goes leaves what broke off from it on the career line.
  add column split_from uuid references public.experience_branches (id) on delete set null,
  add constraint experience_branch_not_from_itself check (split_from <> id);

create index experience_branches_split_from_idx on public.experience_branches (split_from);

-- The same as before, with where each branch broke off from. New branches can
-- come in any order: what refers to what is checked once all of them are in.
create or replace function public.connect_experience(p_branches jsonb, p_records jsonb)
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

  insert into public.experience_branches (id, name, split_from, merged_into)
  select given.id, given.name, given.split_from, given.merged_into
  from jsonb_to_recordset(p_branches)
    as given (id uuid, name text, split_from uuid, merged_into uuid)
  on conflict (id) do update
    set name = excluded.name,
        split_from = excluded.split_from,
        merged_into = excluded.merged_into;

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

-- Replacing a function keeps who may call it. Said again so this file stands on its own.
revoke all on function public.connect_experience(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.connect_experience(jsonb, jsonb) to service_role;
