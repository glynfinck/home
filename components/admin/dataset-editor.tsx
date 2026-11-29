"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";

import { DeleteButton } from "@/components/admin/delete-button";
import {
  DetailSection,
  EditorBar,
  EditorFrame,
  Field,
  Segmented,
  useShortcuts,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  COLUMN_FORMATS,
  COLUMN_TYPES,
  type ColumnDef,
  type DatasetPayload,
} from "@/lib/charts/dataset";
import { formatCell } from "@/lib/charts/format";
import { IMPORT_ACCEPT, draftToPayload, parseImport, type ImportDraft } from "@/lib/charts/import";
import {
  deleteDataset,
  importDatasetVersion,
  rollbackDataset,
  upsertDataset,
  type DatasetInput,
} from "@/lib/actions/charts";
import { formatDate, slugify } from "@/lib/format";

type Tab = "data" | "import" | "details";

type VersionRow = {
  id: string;
  version: number;
  row_count: number;
  checksum: string;
  source_name: string | null;
  note: string | null;
  created_at: string;
};

/**
 * Dataset editor: metadata, a file import with a column mapping step, and the
 * version history.
 *
 * Parsing happens here in the browser rather than on the server, so the
 * mapping grid can be corrected before anything is written. Nothing is stored
 * until the import is confirmed.
 */
export function DatasetEditor({
  initial,
  versions = [],
  current,
  usedBy = [],
}: {
  initial: DatasetInput;
  versions?: VersionRow[];
  current?: { id: string; version: number; payload: DatasetPayload } | null;
  usedBy?: { id: string; slug: string; title: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<DatasetInput>(initial);
  const [saved, setSaved] = React.useState<DatasetInput>(initial);
  const [tab, setTab] = React.useState<Tab>(initial.id ? "data" : "details");
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial.slug));
  const [pending, startTransition] = React.useTransition();
  const [draft, setDraft] = React.useState<ImportDraft | null>(null);
  const [draftColumns, setDraftColumns] = React.useState<ColumnDef[]>([]);
  const [fileName, setFileName] = React.useState("");

  function set<K extends keyof DatasetInput>(key: K, value: DatasetInput[K]) {
    setValues((previous) => ({ ...previous, [key]: value }));
  }

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty || Boolean(draft));

  function save() {
    const next = values;
    startTransition(async () => {
      const result = await upsertDataset(next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(next);
      toast.success("Dataset saved");
      if (!next.id && result.id) router.replace(`/admin/datasets/${result.id}`);
      else router.refresh();
    });
  }

  useShortcuts({ s: save });

  async function onFile(file: File) {
    try {
      const text = await file.text();
      const parsed = parseImport(text, file.name);
      setDraft(parsed);
      setDraftColumns(parsed.columns);
      setFileName(file.name);
      setTab("import");
      for (const warning of parsed.warnings) toast.warning(warning);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the file");
    }
  }

  function confirmImport() {
    if (!draft || !values.id) return;
    startTransition(async () => {
      let payload: DatasetPayload;
      try {
        payload = draftToPayload(draft, draftColumns);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Invalid columns");
        return;
      }

      const result = await importDatasetVersion({
        datasetId: values.id!,
        payload,
        sourceName: fileName,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Imported");
      setDraft(null);
      setTab("data");
      router.refresh();
    });
  }


  const currentColumns = current?.payload.columns ?? [];
  const currentRows = current
    ? (current.payload.data[currentColumns[0]?.key]?.length ?? 0)
    : 0;
  const diff = draft ? columnDiff(currentColumns, draftColumns) : null;

  const tabs = [
    { value: "data" as const, label: "Data" },
    { value: "import" as const, label: draft ? "Import ●" : "Import" },
    { value: "details" as const, label: "Details" },
  ];

  const fileButton = (
    <Button asChild size="sm" variant="outline">
      <label className="cursor-pointer">
        <Upload className="size-4" /> Choose file
        <input
          type="file"
          accept={IMPORT_ACCEPT}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void onFile(file);
            event.target.value = "";
          }}
        />
      </label>
    </Button>
  );

  return (
    <EditorFrame>
      <EditorBar
        backHref="/admin/datasets"
        backLabel="datasets"
        status={saved.id ? saved.status : "draft"}
        dirty={dirty}
        savedNote={
          current ? `v${current.version} · ${currentRows.toLocaleString("en-US")} rows` : saved.id ? "no data yet" : "not saved yet"
        }
      >
        {values.id ? (
          <Segmented className="hidden sm:inline-flex" value={tab} onChange={setTab} options={tabs} />
        ) : null}
        <Button size="sm" onClick={save} disabled={pending}>
          {pending ? <Spinner /> : null} Save
        </Button>
      </EditorBar>

      {values.id ? (
        <div className="border-b border-border/70 px-4 py-2 sm:hidden">
          <Segmented className="flex w-full [&>button]:flex-1" value={tab} onChange={setTab} options={tabs} />
        </div>
      ) : null}

      <div className="flex-1 bg-card/40">
        <div className="border-b border-border/70 px-4 pt-6 pb-4 sm:px-6">
          <textarea
            aria-label="Name"
            rows={1}
            value={values.name}
            placeholder="Dataset name"
            onChange={(event) => {
              set("name", event.target.value);
              if (!slugTouched) set("slug", slugify(event.target.value));
            }}
            className="field-sizing-content w-full resize-none bg-transparent font-serif text-[24px] leading-tight font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50"
          />
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {values.slug || "slug"}
            {values.source ? ` · source: ${values.source}` : ""}
          </p>
        </div>

        {tab === "data" && values.id ? (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 px-4 py-5 sm:px-6">
              {current && currentColumns.length > 0 ? (
                <>
                  <p className="mb-3 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                    Serving v{current.version}{" "}
                    <span className="tracking-normal normal-case">
                      · first rows of {currentRows.toLocaleString("en-US")}, as the site formats them
                    </span>
                  </p>
                  <PreviewGrid columns={currentColumns} data={current.payload.data} />
                </>
              ) : (
                <div className="grid place-items-center gap-3 rounded-lg border border-dashed border-border py-12 text-center">
                  <p className="text-sm text-muted-foreground">No data yet. Import a file to create version 1.</p>
                  {fileButton}
                </div>
              )}
            </div>
            <div className="border-t border-border/70 px-4 sm:px-6 lg:border-t-0 lg:border-l">
              <DetailSection title="Versions" note={`${versions.length}`}>
                {versions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">None yet.</p>
                ) : (
                  <ol className="grid gap-2">
                    {versions.map((version) => {
                      const isCurrent = version.id === current?.id;
                      return (
                        <li
                          key={version.id}
                          className="grid gap-0.5 border-l-2 pl-3 text-sm"
                          style={{ borderColor: isCurrent ? "var(--brand)" : "var(--border)" }}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs">
                              v{version.version} · {version.row_count.toLocaleString("en-US")} rows
                            </span>
                            {isCurrent ? (
                              <span className="font-mono text-[11px] text-brand">serving</span>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                disabled={pending}
                                onClick={() =>
                                  startTransition(async () => {
                                    const result = await rollbackDataset(values.id!, version.id);
                                    if (!result.ok) toast.error(result.error);
                                    else {
                                      toast.success(result.message ?? "Switched");
                                      router.refresh();
                                    }
                                  })
                                }
                              >
                                <RotateCcw className="size-3.5" /> Serve
                              </Button>
                            )}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {formatDate(version.created_at)}
                            {version.source_name ? ` · ${version.source_name}` : ""}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </DetailSection>
              <DetailSection title="Used by" note={`${usedBy.length} charts`}>
                {usedBy.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No chart binds this dataset yet.</p>
                ) : (
                  <ul className="grid gap-1 text-sm">
                    {usedBy.map((chart) => (
                      <li key={chart.id} className="flex items-baseline justify-between gap-2">
                        <Link href={`/admin/charts/${chart.id}`} className="truncate hover:text-brand">
                          {chart.title}
                        </Link>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{chart.slug}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </DetailSection>
            </div>
          </div>
        ) : null}

        {tab === "import" && values.id ? (
          <div className="px-4 py-5 sm:px-6">
            {!draft ? (
              <div className="grid place-items-center gap-3 rounded-lg border border-dashed border-border px-4 py-12 text-center">
                <p className="font-mono text-xs text-muted-foreground">
                  CSV, TSV, JSON rows, JSON columns or NDJSON
                </p>
                {fileButton}
                <p className="max-w-sm text-xs text-muted-foreground">
                  Parsed here in the browser. You check the columns and the change before anything is saved, and identical data isn&apos;t imported twice.
                </p>
              </div>
            ) : (
              <div className="grid gap-5">
                <div className="grid gap-px overflow-hidden rounded-lg border border-border/70 bg-border/70 sm:grid-cols-4">
                  <DiffTile label="file" value={fileName} mono />
                  <DiffTile
                    label="rows"
                    value={
                      current
                        ? `${currentRows.toLocaleString("en-US")} → ${draft.rowCount.toLocaleString("en-US")}`
                        : draft.rowCount.toLocaleString("en-US")
                    }
                    tone={current && draft.rowCount < currentRows ? "warn" : undefined}
                  />
                  <DiffTile
                    label="columns"
                    value={`${diff!.added.length ? `+${diff!.added.length} ` : ""}${diff!.removed.length ? `−${diff!.removed.length} ` : ""}${diff!.changed.length ? `~${diff!.changed.length}` : ""}`.trim() || "same"}
                    tone={diff!.removed.length ? "warn" : undefined}
                  />
                  <DiffTile label="becomes" value={`v${(current?.version ?? 0) + 1}`} />
                </div>
                {diff!.removed.length > 0 ? (
                  <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    Dropped from the current version: <span className="font-mono">{diff!.removed.join(", ")}</span>. Charts that use them will break.
                  </p>
                ) : null}

                <div className="overflow-x-auto rounded-lg border border-border/70 bg-background">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                      <tr className="border-b border-border/70">
                        <th className="px-3 py-2 font-medium">column</th>
                        <th className="px-3 py-2 font-medium">label</th>
                        <th className="px-3 py-2 font-medium">type</th>
                        <th className="px-3 py-2 font-medium">format</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {draftColumns.map((column, index) => {
                        const state = diff!.added.includes(column.key)
                          ? "new"
                          : diff!.changed.includes(column.key)
                            ? "changed"
                            : null;
                        const update = (patch: Partial<ColumnDef>) =>
                          setDraftColumns((columns) =>
                            columns.map((c, i) => (i === index ? { ...c, ...patch } : c)),
                          );
                        return (
                          <tr key={column.key} className="border-b border-border/40 last:border-0">
                            <td className="px-3 py-1.5 font-mono">
                              {column.key}
                              {state ? (
                                <span className={"ml-2 text-[10px] " + (state === "new" ? "text-brand" : "text-amber-600 dark:text-amber-400")}>
                                  {state}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-3 py-1.5">
                              <Input
                                aria-label={`Label for ${column.key}`}
                                value={column.label}
                                onChange={(event) => update({ label: event.target.value })}
                                className="h-8 min-w-36"
                              />
                            </td>
                            <td className="px-3 py-1.5">
                              <Select value={column.type} onValueChange={(value) => update({ type: value as ColumnDef["type"] })}>
                                <SelectTrigger className="h-8 w-28">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {COLUMN_TYPES.map((type) => (
                                    <SelectItem key={type} value={type}>
                                      {type}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-3 py-1.5">
                              <Select
                                value={column.format ?? "plain"}
                                onValueChange={(value) => update({ format: value as ColumnDef["format"] })}
                              >
                                <SelectTrigger className="h-8 w-32">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {COLUMN_FORMATS.map((format) => (
                                    <SelectItem key={format} value={format}>
                                      {format}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-3 py-1.5 text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setDraftColumns((columns) => columns.filter((_, i) => i !== index))}
                              >
                                Drop
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {draftColumns.length > 0 ? (
                  <div>
                    <p className="mb-2 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                      Preview <span className="tracking-normal normal-case">· first rows</span>
                    </p>
                    <PreviewGrid columns={draftColumns} data={draft.data} />
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={confirmImport} disabled={pending}>
                    {pending ? <Spinner /> : null} Import as v{(current?.version ?? 0) + 1}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {tab === "details" || !values.id ? (
          <div className="mx-auto max-w-2xl px-4 sm:px-6">
            <DetailSection title="Details">
              <Field label="Slug">
                <Input
                  value={values.slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    set("slug", event.target.value);
                  }}
                  className="font-mono text-sm"
                />
              </Field>
              <Field label="Description">
                <textarea
                  rows={2}
                  value={values.description}
                  onChange={(event) => set("description", event.target.value)}
                  className="field-sizing-content min-h-16 w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                />
              </Field>
              <Field label="Source" aside="printed under every figure">
                <Input
                  value={values.source}
                  onChange={(event) => set("source", event.target.value)}
                  placeholder="Kraken spot, 1-min bars"
                />
              </Field>
            </DetailSection>
            <DetailSection title="Publish" note="only published data is public">
              <Segmented
                className="flex w-full [&>button]:flex-1 sm:max-w-sm"
                value={values.status}
                onChange={(status) => set("status", status)}
                options={[
                  { value: "draft", label: "Draft" },
                  { value: "published", label: "Published" },
                  { value: "archived", label: "Archived" },
                ]}
              />
            </DetailSection>
            {values.id ? (
              <DetailSection title="Danger zone">
                <div className="self-start">
                  <DeleteButton
                    label="Dataset"
                    description="Charts bound to this dataset will refuse the delete."
                    action={() => deleteDataset(values.id!)}
                    redirectTo="/admin/datasets"
                  />
                </div>
              </DetailSection>
            ) : (
              <p className="py-4 text-sm text-muted-foreground">Save the dataset first, then import its data.</p>
            )}
          </div>
        ) : null}
      </div>
    </EditorFrame>
  );
}

/** What an import changes about the columns, compared with what is served. */
function columnDiff(before: ColumnDef[], after: ColumnDef[]) {
  const old = new Map(before.map((c) => [c.key, c]));
  const next = new Set(after.map((c) => c.key));
  return {
    added: after.filter((c) => !old.has(c.key)).map((c) => c.key),
    removed: before.filter((c) => !next.has(c.key)).map((c) => c.key),
    changed: after
      .filter((c) => {
        const prev = old.get(c.key);
        return prev && (prev.type !== c.type || (prev.format ?? "plain") !== (c.format ?? "plain"));
      })
      .map((c) => c.key),
  };
}

function DiffTile({
  label,
  value,
  tone,
  mono,
}: {
  label: string;
  value: string;
  tone?: "warn";
  mono?: boolean;
}) {
  return (
    <div className="grid gap-1 bg-background px-3 py-2.5">
      <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">{label}</span>
      <span
        className={
          "truncate text-sm tabular-nums " +
          (mono ? "font-mono text-xs " : "font-mono ") +
          (tone === "warn" ? "text-amber-600 dark:text-amber-400" : "text-foreground")
        }
      >
        {value}
      </span>
    </div>
  );
}

/** First rows of a payload, formatted the way the published table will be. */
function PreviewGrid({
  columns,
  data,
}: {
  columns: ColumnDef[];
  data: Record<string, (string | number | boolean | null)[]>;
}) {
  const rows = Math.min(data[columns[0]?.key]?.length ?? 0, 8);

  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-left text-xs">
        <thead className="bg-muted/40">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className="px-3 py-2 font-medium">
                {column.label}
                <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                  {column.type}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono">
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i} className="border-t border-border/40">
              {columns.map((column) => (
                <td key={column.key} className="px-3 py-1.5 tabular-nums">
                  {formatCell(data[column.key]?.[i] ?? null, column)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
