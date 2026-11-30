import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/**
 * Whether the server's Supabase env is configured. False during a build with
 * no credentials (e.g. a Vercel *preview* deployment, which doesn't receive
 * Production env vars) — the data layer then serves empty instead of crashing
 * the build. See lib/data/util.ts.
 */
export const supabaseConfigured = Boolean(url && serviceKey);

/**
 * Cookie-free client for the site's cached public reads (lib/data/*).
 *
 * The database grants nothing to the anon or authenticated roles (migration
 * 20261201000000_api_only), so every read and write goes through this app.
 * This client runs with the service role, which RLS does not filter: each
 * reader therefore states what a visitor may see itself (published rows,
 * visible comments), and tests/integration/content.test.ts checks drafts stay
 * out.
 *
 * `unstable_cache` forbids reading cookies inside the cached scope, which is
 * why it carries no session. Falls back to a harmless placeholder when env is
 * absent so the module can still be imported during a credential-less build;
 * reads are guarded by `safeRead`, which short-circuits to empty when
 * `supabaseConfigured` is false.
 */
export const contentDb = createClient<Database>(
  url ?? "http://127.0.0.1:54321",
  serviceKey ?? "service-role-placeholder",
  {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      // unstable_cache is the single caching layer. Without this, Next's
      // patched fetch can cache the inner REST call itself, so tag
      // revalidation would re-run the callback only to re-read a stale
      // fetch-cache entry.
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  },
);
