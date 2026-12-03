"use client";

import * as React from "react";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { refreshSite } from "@/lib/actions/admin";
import { cn } from "@/lib/utils";

/**
 * Clears every cached read and rendered page on the public site, so an edit
 * made anywhere (Studio, a script, a missed save) shows on the next visit.
 * Shared by the button and the editors' overflow menu.
 */
export function useRefreshSite() {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const refresh = React.useCallback(
    () =>
      startTransition(async () => {
        const result = await refreshSite();
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success("Site refreshed — every page shows the latest content");
        router.refresh();
      }),
    [router],
  );

  return { pending, refresh };
}

/**
 * Icon-only on a phone; labelled from `sm` up. `ghost` sits among the
 * navbar's icon buttons (theme, account), as the site's search pill does.
 */
export function RefreshSiteButton({
  className,
  variant = "outline",
}: {
  className?: string;
  variant?: "outline" | "ghost";
}) {
  const { pending, refresh } = useRefreshSite();

  return (
    <Button
      type="button"
      variant={variant}
      onClick={refresh}
      disabled={pending}
      aria-label="Refresh site"
      title="Clear the site's cache so every page shows the latest content"
      className={cn(
        "size-9 shrink-0 px-0 sm:h-8 sm:w-auto sm:px-2.5",
        variant === "outline" && "bg-card",
        variant === "ghost" && "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {pending ? <Spinner /> : <RefreshCw />}
      <span className="hidden sm:inline">{pending ? "Refreshing…" : "Refresh site"}</span>
    </Button>
  );
}
