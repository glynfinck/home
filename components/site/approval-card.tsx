"use client";

import * as React from "react";
import Link from "@/components/site/link";
import { CircleCheck, CircleX, ShieldAlert, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { SignInButtons } from "@/components/site/sign-in-buttons";
import { answerApproval } from "@/lib/actions/approvals";

export type ApprovalView =
  | { kind: "signed-out" }
  | { kind: "gone" }
  | {
      kind: "ask";
      id: string;
      about: string;
      operation: string;
      what: string[];
      input: Record<string, unknown>;
      state: "waiting" | "approved" | "declined" | "expired";
    };

export function ApprovalCard({ id, view }: { id: string; view: ApprovalView }) {
  const [state, setState] = React.useState(view.kind === "ask" ? view.state : null);
  const [answering, setAnswering] = React.useState<"approve" | "decline" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  if (view.kind === "signed-out") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <ShieldAlert className="size-5 text-muted-foreground" aria-hidden />
            Approve a change
          </CardTitle>
          <CardDescription>
            An app connected to glyn.dev wants to do something that can&apos;t be undone. Sign in
            to see what it is.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignInButtons size="default" next={`/approve/${encodeURIComponent(id)}`} />
        </CardContent>
      </Card>
    );
  }

  if (view.kind === "gone") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Nothing to approve</CardTitle>
          <CardDescription>
            This request doesn&apos;t exist, or it was made for another account.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild variant="outline">
            <Link href="/">Back to glyn.dev</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  async function answer(approve: boolean) {
    setAnswering(approve ? "approve" : "decline");
    setError(null);
    const result = await answerApproval(id, approve);
    setAnswering(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setState(approve ? "approved" : "declined");
  }

  const busy = answering !== null;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-xl">
            <ShieldAlert className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            Approve a change
          </CardTitle>
          <StateBadge state={state!} />
        </div>
        <CardDescription>
          An app connected to glyn.dev asked to do this. It can&apos;t be undone.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-muted-foreground">{view.operation}</p>
          <p className="text-sm">{view.about}.</p>
        </div>
        {view.what.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">What goes</p>
            <ul className="list-disc space-y-1 pl-5 text-sm break-words">
              {view.what.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">The request as sent</summary>
          <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-3 text-xs">
            {JSON.stringify(view.input, null, 2)}
          </pre>
        </details>
        {state === "approved" ? (
          <Alert>
            <CircleCheck aria-hidden />
            <AlertDescription>Approved. Go back to Claude and it will carry on.</AlertDescription>
          </Alert>
        ) : state === "declined" ? (
          <Alert>
            <CircleX aria-hidden />
            <AlertDescription>Declined. Nothing was changed.</AlertDescription>
          </Alert>
        ) : state === "expired" ? (
          <Alert>
            <AlertDescription>This request expired. Ask again from the app if you still want it.</AlertDescription>
          </Alert>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
      {state === "waiting" ? (
        <CardFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="w-full sm:w-auto" disabled={busy} onClick={() => answer(false)}>
            {answering === "decline" ? <Spinner /> : null}
            Decline
          </Button>
          <Button variant="destructive" className="w-full sm:w-auto" disabled={busy} onClick={() => answer(true)}>
            {answering === "approve" ? <Spinner /> : null}
            Approve
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}

function StateBadge({ state }: { state: "waiting" | "approved" | "declined" | "expired" }) {
  const label = { waiting: "Waiting", approved: "Approved", declined: "Declined", expired: "Expired" }[state];
  return <Badge variant={state === "waiting" ? "secondary" : "outline"}>{label}</Badge>;
}
