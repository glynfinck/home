import { CommandLine } from "@/components/site/command-line";

/**
 * How a public index page opens: its shell command, then the title and the
 * one-line description. The same shape as the admin's page header, with the
 * site's `$` prompt in place of the admin's `#`.
 *
 * The header sits outside the page's data boundary, so it paints at once and
 * types its command while the list below is still a skeleton.
 */
export function PageHeader({
  command,
  title,
  description,
}: {
  command: string;
  title: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <header>
      <CommandLine command={command} mode="typed" className="text-xs" />
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
      {description ? (
        <p className="mt-3 max-w-2xl text-muted-foreground">{description}</p>
      ) : null}
    </header>
  );
}
