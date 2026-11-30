import type { Metadata } from "next";

import { ConsentCard } from "@/components/site/oauth-consent";
import { currentIsAdmin } from "@/lib/actions/guard";
import { allowedClientIds } from "@/lib/mcp/clients";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Connect an app",
  robots: { index: false, follow: false },
};

/**
 * glyn.dev/oauth/consent?authorization_id=…: where Supabase Auth's OAuth
 * server sends Glyn when an MCP client (Claude) asks to manage the site as
 * him (lib/mcp/server.ts). Signs in in place, says which app is asking and
 * what it could do, and Allow or Don't allow sends him back to the app.
 */
export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string }>;
}) {
  const { authorization_id: authorizationId = "" } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAdmin = user ? await currentIsAdmin() : false;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
      <ConsentCard
        authorizationId={authorizationId}
        signedIn={!!user}
        email={user?.email ?? null}
        isAdmin={isAdmin}
        allowedClients={allowedClientIds()}
      />
    </div>
  );
}
