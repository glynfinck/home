-- =============================================================================
-- API only: the browser can't reach the database at all.
--
-- Until now the site's anon key could read published rows straight from the
-- Data API, a signed-in reader could write their own comments there, and the
-- admin's session could write anything, all fenced by RLS. Now every read and
-- write goes through the Next app (glyn.dev): its pages, its routes
-- (/api/comments, /api/views, /api/download, /api/resume), its admin server
-- actions and the admin MCP, which all run on the operations in lib/ops or
-- the rules in lib/comments.ts, with the service role, after checking who is
-- asking.
--
-- So the roles a browser can hold, anon and authenticated, are granted
-- nothing here: no schema, no tables, no functions, no storage policies.
-- Supabase Auth (sign-in) is unaffected; it never used these grants.
--
-- The RLS policies stay as they were. They no longer decide anything (the
-- service role bypasses them and the other roles can't reach the tables),
-- but they are a second fence should a grant ever come back.
-- =============================================================================

-- Download logging takes the reader's id from the app, which knows it from
-- the session; auth.uid() is null under the service role.
drop function public.log_paper_download(text, text, text, text);
drop function public.log_resume_download(text, text, text);

create function public.log_paper_download(
  paper_slug text,
  p_referrer text default null,
  p_country text default null,
  p_flag text default null,
  p_user_id uuid default null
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
  values (v_paper_id, p_user_id, p_referrer, p_country, v_flag);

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
  p_flag text default null,
  p_user_id uuid default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.resume_downloads (user_id, referrer, country, flag)
  values (
    p_user_id,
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

-- ---------------------------------------------------------------------------
-- Revoke everything the browser's roles held in public
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
-- Functions are executable by PUBLIC (every role) unless revoked from it.
revoke all on all functions in schema public from public, anon, authenticated;
revoke usage on schema public from anon, authenticated;

-- Tables, sequences and functions made by later migrations start closed too.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from public, anon, authenticated;

-- The app's own role keeps everything.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges for role postgres in schema public
  grant all on tables to service_role;
alter default privileges for role postgres in schema public
  grant all on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;

-- ---------------------------------------------------------------------------
-- Storage: the app uploads, lists and deletes with the service role, and
-- hands the admin's browser a signed upload URL for large files. Public media
-- is still served by its public URL, which needs no policy; research PDFs by
-- the 60-second signed URL /api/download mints.
-- ---------------------------------------------------------------------------

drop policy if exists "Public read media" on storage.objects;
drop policy if exists "Admins insert media" on storage.objects;
drop policy if exists "Admins update media" on storage.objects;
drop policy if exists "Admins delete media" on storage.objects;
drop policy if exists "Admins read research" on storage.objects;
drop policy if exists "Admins insert research" on storage.objects;
drop policy if exists "Admins update research" on storage.objects;
drop policy if exists "Admins delete research" on storage.objects;
