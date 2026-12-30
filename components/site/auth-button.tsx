"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { Globe, LogIn, LogOut, ShieldCheck } from "lucide-react";
import Link from "@/components/site/link";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SignInDialog } from "@/components/site/sign-in-dialog";
import { sessionIsAdmin } from "@/lib/actions/session";
import { createClient } from "@/lib/supabase/client";
import { useSitePathname } from "@/lib/use-site-pathname";

/**
 * Session-aware control for the navbar. Pages stay cacheable because auth
 * state is resolved in the browser, not during server render.
 *
 * The optional props let the mobile overlay reuse this control: `onRequestSignIn`
 * swaps the signed-out state for a labeled button that hands sign-in back to the
 * caller (so the overlay can close before opening the dialog, avoiding a nested
 * Dialog-in-Sheet), and `onNavigate` fires when a menu link is chosen so the
 * overlay can close itself.
 */
export function AuthButton({
  onRequestSignIn,
  onNavigate,
}: {
  onRequestSignIn?: () => void;
  onNavigate?: () => void;
} = {}) {
  const router = useRouter();
  const inAdmin = useSitePathname().startsWith("/admin");
  const [user, setUser] = React.useState<User | null>(null);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    const supabase = createClient();

    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      setLoaded(true);
      if (user) void sessionIsAdmin().then(setIsAdmin);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session?.user) setIsAdmin(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
  }

  // Reserve layout space to avoid navbar shift while resolving
  if (!loaded) return <div className="size-8" aria-hidden />;

  if (!user) {
    if (onRequestSignIn) {
      return (
        <Button variant="outline" size="sm" onClick={onRequestSignIn}>
          <LogIn className="size-4" /> Sign in
        </Button>
      );
    }
    return (
      <SignInDialog>
        <Button variant="ghost" size="icon" aria-label="Sign in">
          <LogIn className="size-4" />
        </Button>
      </SignInDialog>
    );
  }

  const name =
    (user.user_metadata.full_name as string | undefined) ??
    (user.user_metadata.name as string | undefined) ??
    user.email ??
    "Account";
  const avatarUrl = user.user_metadata.avatar_url as string | undefined;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label="Account menu"
          className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Avatar className="size-8 border border-border/60">
            <AvatarImage src={avatarUrl} alt={name} />
            <AvatarFallback className="text-xs">
              {name.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="truncate">{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {/* The same menu in the admin's navbar leads back the other way. */}
        {inAdmin ? (
          <DropdownMenuItem asChild>
            <Link href="/" onClick={onNavigate}>
              <Globe className="size-4" /> View site
            </Link>
          </DropdownMenuItem>
        ) : isAdmin ? (
          <DropdownMenuItem asChild>
            <Link href="/admin" onClick={onNavigate}>
              <ShieldCheck className="size-4" /> Admin
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          onClick={() => {
            onNavigate?.();
            signOut();
          }}
        >
          <LogOut className="size-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
