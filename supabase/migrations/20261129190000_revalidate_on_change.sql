-- Direct database edits go live in seconds.
--
-- The site caches every public read for up to an hour. Admin saves expire
-- the right cache tags themselves, but an edit made in Supabase Studio, the
-- SQL editor or a script never reached the site until the timer ran out.
--
-- After any write to a content table, this trigger asks the site to expire
-- that table's cache tags: POST <url> { "table": "<name>" } with the
-- `x-revalidate-secret` header (see app/api/revalidate/route.ts). It fires
-- once per statement, not per row, so a bulk update makes one call.
--
-- pg_net queues the request inside the transaction and its worker sends it
-- after commit, so a rolled-back edit never calls the site and the site never
-- refetches before the new rows are visible.
--
-- The URL and secret live in Vault, not in this file:
--   select vault.create_secret('https://glyn.dev/api/revalidate', 'site_revalidate_url');
--   select vault.create_secret('<secret>', 'site_revalidate_secret');
-- Without both (local dev, CI) the trigger does nothing. A failure only
-- raises a warning: a cache refresh must never block or undo a write.

create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.notify_site_revalidate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target text;
  secret text;
begin
  select decrypted_secret into target
    from vault.decrypted_secrets where name = 'site_revalidate_url';
  select decrypted_secret into secret
    from vault.decrypted_secrets where name = 'site_revalidate_secret';
  if target is null or secret is null then
    return null;
  end if;

  perform net.http_post(
    url := target,
    body := jsonb_build_object('table', tg_table_name),
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-revalidate-secret', secret
    ),
    timeout_milliseconds := 10000
  );
  return null;
exception when others then
  raise warning 'notify_site_revalidate(%): %', tg_table_name, sqlerrm;
  return null;
end;
$$;

revoke all on function private.notify_site_revalidate() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'site_settings',
    'projects',
    'posts',
    'research_papers',
    'post_papers',
    'tag_kinds',
    'datasets',
    'dataset_versions',
    'charts',
    'chart_datasets'
  ] loop
    execute format('drop trigger if exists revalidate_site on public.%I', t);
    execute format(
      'create trigger revalidate_site
         after insert or update or delete or truncate on public.%I
         for each statement execute function private.notify_site_revalidate()',
      t
    );
  end loop;
end;
$$;
