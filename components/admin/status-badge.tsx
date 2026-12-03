import { Chip } from "@/components/site/chip";
import { cn } from "@/lib/utils";

/**
 * A post's, project's or paper's status, as the site's own chip (the mono
 * outline used for tags): green when it is live, muted while it is a draft,
 * struck through once archived.
 */
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Chip
      className={cn(
        status === "published" && "border-brand/40 text-brand",
        status !== "published" && "text-muted-foreground",
        status === "archived" && "line-through",
        className,
      )}
    >
      {status}
    </Chip>
  );
}
