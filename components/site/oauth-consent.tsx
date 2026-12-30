"use client";

import * as React from "react";
import Link from "@/components/site/link";
import type { OAuthAuthorizationDetails } from "@supabase/supabase-js";
import { KeyRound, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { SignInButtons } from "@/components/site/sign-in-buttons";
import { clientAllowed } from "@/lib/mcp/clients";
import { createClient } from "@/lib/supabase/client";

type State =
  | { kind: "loading" }
  | { kind: "ask"; details: OAuthAuthorizationDetails }
  | { kind: "gone"; message: string }
  | { kind: "leaving" };

/** Off to the app that asked: its own page, carrying Supabase's answer. */
function goBack(url: string) {
  window.location.assign(url);
}

export function ConsentCard({
  authorizationId,
  signedIn,
  email,
  isAdmin,
  allowedClients = null,
}: {
  authorizationId: string;
  signedIn: boolean;
  email: string | null;
  isAdmin: boolean;
  /** The only apps that may be allowed (MCP_CLIENT_IDS); null lets any registered app ask. */
  allowedClients?: string[] | null;
}) {
  const [state, setState] = React.useState<State>({ kind: "loading" });
  const [answering, setAnswering] = React.useState<"allow" | "deny" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!signedIn || !authorizationId) return;
    let live = true;
    createClient()
      .auth.oauth.getAuthorizationDetails(authorizationId)
      .then(({ data, error }) => {
        if (!live) return;
        if (error || !data) {
          setState({ kind: "gone", message: error?.message ?? "This request has expired." });
        } else if ("authorization_id" in data) {
          setState({ kind: "ask", details: data });
        } else {
          // Already allowed: straight back to the app.
          setState({ kind: "leaving" });
          goBack(data.redirect_url);
        }
      });
    return () => {
      live = false;
    };
  }, [signedIn, authorizationId]);

  async function answer(allow: boolean) {
    setAnswering(allow ? "allow" : "deny");
    setError(null);
    const oauth = createClient().auth.oauth;
    const options = { skipBrowserRedirect: true };
    const { data, error } = allow
      ? await oauth.approveAuthorization(authorizationId, options)
      : await oauth.denyAuthorization(authorizationId, options);
    if (error || !data) {
      setError(error?.message ?? "That didn't go through. Try again.");
      setAnswering(null);
      return;
    }
    setState({ kind: "leaving" });
    goBack(data.redirect_url);
  }

  if (!authorizationId) {
    return <Gone message="This page opens from an app asking to connect, such as Claude." />;
  }

  if (!signedIn) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <KeyRound className="size-5 text-muted-foreground" aria-hidden />
            Connect an app
          </CardTitle>
          <CardDescription>
            An app wants to manage glyn.dev as you. Sign in first, then you can allow it or not.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignInButtons
            size="default"
            next={`/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`}
          />
        </CardContent>
      </Card>
    );
  }

  if (state.kind === "gone") return <Gone message={state.message} />;

  if (state.kind !== "ask") {
    return (
      <Card aria-busy="true">
        <CardHeader>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="mt-2 h-4 w-full" />
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-3/5" />
        </CardContent>
      </Card>
    );
  }

  const { client, redirect_uri: redirectUri } = state.details;
  const busy = answering !== null;
  const knownApp = clientAllowed(client.id, allowedClients);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <KeyRound className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 break-words">Let {client.name} manage glyn.dev?</span>
        </CardTitle>
        <CardDescription>
          It will be able to do everything you can do in the admin, as you: read drafts and
          analytics, write and publish posts, projects and papers, upload files and delete
          things. Anything it deletes waits until you approve it on glyn.dev.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          {client.uri ? (
            <>
              <dt className="text-muted-foreground">Website</dt>
              <dd className="break-all">{client.uri}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Sends you to</dt>
          <dd className="break-all">{redirectUri}</dd>
          {email ? (
            <>
              <dt className="text-muted-foreground">Signed in as</dt>
              <dd className="break-all">{email}</dd>
            </>
          ) : null}
        </dl>
        {!knownApp ? (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>glyn.dev doesn&apos;t know this app</AlertTitle>
            <AlertDescription>
              Only the apps you set up can connect. If you didn&apos;t just click Connect in Claude
              yourself, someone else sent you here: choose Don&apos;t allow.
            </AlertDescription>
          </Alert>
        ) : null}
        {!isAdmin ? (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>This account isn&apos;t the site&apos;s admin</AlertTitle>
            <AlertDescription>
              The app could sign in but couldn&apos;t do anything. Sign in with the admin account
              instead.
            </AlertDescription>
          </Alert>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
      <CardFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          disabled={busy}
          onClick={() => answer(false)}
        >
          {answering === "deny" ? <Spinner /> : null}
          Don&apos;t allow
        </Button>
        <Button className="w-full sm:w-auto" disabled={busy || !isAdmin || !knownApp} onClick={() => answer(true)}>
          {answering === "allow" ? <Spinner /> : null}
          Allow
        </Button>
      </CardFooter>
    </Card>
  );
}

function Gone({ message }: { message: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Nothing to connect</CardTitle>
        <CardDescription>{message} Start again from the app.</CardDescription>
      </CardHeader>
      <CardFooter>
        <Button asChild variant="outline">
          <Link href="/">Back to glyn.dev</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
