"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { GitHubIcon } from "@/components/site/social-icons";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useSitePathname } from "@/lib/use-site-pathname";

function GoogleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
    </svg>
  );
}

export function SignInButtons({
  size = "sm",
  className,
  next,
}: {
  size?: "sm" | "default";
  className?: string;
  /** Where to land after signing in; this page by default. */
  next?: string;
}) {
  const pathname = useSitePathname();
  const [pending, setPending] = React.useState<"github" | "google" | null>(null);

  async function signIn(provider: "github" | "google") {
    setPending(provider);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next ?? pathname)}`,
      },
    });
    if (error) {
      toast.error("Sign-in failed", { description: error.message });
      setPending(null);
    }
    // On success the browser navigates away to the provider.
  }

  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      <Button
        variant="outline"
        size={size}
        className="w-full"
        disabled={pending !== null}
        onClick={() => signIn("github")}
      >
        {pending === "github" ? <Spinner /> : <GitHubIcon className="size-4" />}
        Continue with GitHub
      </Button>
      <Button
        variant="outline"
        size={size}
        className="w-full"
        disabled={pending !== null}
        onClick={() => signIn("google")}
      >
        {pending === "google" ? <Spinner /> : <GoogleIcon className="size-4" />}
        Continue with Google
      </Button>
    </div>
  );
}
