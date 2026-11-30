-- What an MCP client can't undo waits for Glyn.
--
-- A destructive operation (a delete) called through /mcp doesn't run until
-- Glyn approves that exact request on glyn.dev/approve/<id>. The MCP server
-- writes a pending row here and sends the client to that page by URL
-- elicitation; the client's retry finds the approval, uses it once and runs.
-- Modelled on Jonz's api_approvals.
--
-- Only the server reaches this table, with the service role, after its own
-- checks: no grants for anon or authenticated, so an MCP client's token
-- can't approve its own request through the Data API.

create table public.mcp_approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  operation text not null,
  -- sha256 of the operation name and its checked input, key order fixed
  request_hash text not null,
  input jsonb not null,
  client_id text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  approved_at timestamptz,
  declined_at timestamptz,
  used_at timestamptz,
  constraint mcp_approvals_one_answer check (approved_at is null or declined_at is null)
);

create index mcp_approvals_lookup_idx
  on public.mcp_approvals (user_id, request_hash, created_at desc);

alter table public.mcp_approvals enable row level security;
revoke all on public.mcp_approvals from anon, authenticated;

-- An app's token is not the admin's own.
--
-- A token Supabase's OAuth server issues to an app (Claude, through /mcp)
-- carries `client_id`. Every admin policy asks is_admin(), so answering false
-- for such a token means the app can't go around /mcp to the Data API or
-- Storage and skip the approval above: /mcp checks the token belongs to the
-- admin, then acts with the service role. The admin's own sessions (the
-- admin pages) carry no client_id and are unchanged.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (auth.jwt() ->> 'client_id') is null
      and (select p.is_admin from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

-- /mcp moderates comments as the service role, after its own admin check.
create or replace function public.moderate_comment(
  comment_id uuid,
  new_status public.comment_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.is_admin() or (select auth.role()) = 'service_role') then
    raise exception 'not authorized';
  end if;

  update public.comments set status = new_status where id = comment_id;
end;
$$;

revoke all on function public.moderate_comment(uuid, public.comment_status) from public;
grant execute on function public.moderate_comment(uuid, public.comment_status) to authenticated, service_role;
