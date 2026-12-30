-- =============================================================================
-- The latest commits of each public repository, so the visitor chat can answer
-- what Glyn has been coding lately.
--
-- Only commits written from the accounts in the chat's settings are kept, the
-- newest first, each as {"at": when, "message": its first line}. Null means
-- the repository was copied before this column was there: the hourly check
-- (lib/github-sync.ts) takes that as a reason to copy it again.
-- =============================================================================

alter table public.github_repos
  add column commits jsonb check (jsonb_typeof(commits) = 'array');
