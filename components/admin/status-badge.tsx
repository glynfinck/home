import type { ReactNode } from "react";

import { Chip } from "@/components/site/chip";
import { cn } from "@/lib/utils";

/**
 * A post's, project's or paper's status, as the site's own chip (the mono
 * outline used for tags): green when it is live, muted while it is a draft,
 * struck through once archived.
 */
export function StatusBadge({
  status,
  className,
  after,
}: {
  status: string;
  className?: string;
  /** Drawn after the word, such as a menu's arrow. */
  after?: ReactNode;
}) {
  return (
    <Chip
      className={cn(
        status === "published" && "border-brand/40 text-brand",
        status !== "published" && "text-muted-foreground",
        // On the word alone: a line through the chip would cross the arrow.
        status === "archived" && !after && "line-through",
        className,
      )}
    >
      {status === "archived" && after ? <span className="line-through">{status}</span> : status}
      {after}
    </Chip>
  );
}
