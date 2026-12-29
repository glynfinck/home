-- =============================================================================
-- Two rules about experience records that the app already refuses to break,
-- held by the database as well, so an edit in the Supabase dashboard or a
-- script can't break them either.
-- =============================================================================

-- A job can't end before it started. A bare year is taken at its widest, the
-- same as endsAfter() in lib/experience.ts.
alter table public.experience
  add constraint experience_ends_after_it_starts check (
    ended is null
    or (case when length(ended) = 4 then ended || '-12' else ended end) collate "C"
       >= (case when length(date) = 4 then date || '-01' else date end) collate "C"
  );

-- A record can't be moved under one that already sits under it, at any depth.
-- Both would then hang off each other and drop out of the page. A new record
-- has nothing under it yet, so only a move needs checking.
create function private.refuse_experience_loop()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    with recursive above as (
      select e.id, e.parent_id from public.experience e where e.id = new.parent_id
      union
      select e.id, e.parent_id from public.experience e join above a on e.id = a.parent_id
    )
    select 1 from above where above.id = new.id
  ) then
    raise exception 'An experience record can''t sit under one that is already under it'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger refuse_experience_loop
  before update of parent_id on public.experience
  for each row
  when (new.parent_id is distinct from old.parent_id)
  execute function private.refuse_experience_loop();
