"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { DeleteButton } from "@/components/admin/delete-button";
import {
  DetailSection,
  DraftBanner,
  EditorHeader,
  EditorShell,
  Field,
  Segmented,
  useLocalDraft,
  useShortcuts,
  useTabParam,
  useUnsavedGuard,
} from "@/components/admin/editor-shell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { deleteChart, upsertChart, type ChartInput } from "@/lib/actions/charts";
import { LABEL_EXPRESSIONS } from "@/lib/charts/expr";
import type { ColumnDef } from "@/lib/charts/dataset";
import { slugify } from "@/lib/format";

type Pane = "data" | "chart" | "spec";

export type DatasetOption = { slug: string; name: string; columns: ColumnDef[] };

/**
 * Chart studio: the data on the left, the live chart in the middle (drawn by
 * the real renderer), and the spec on the right, as a short form for the
 * common cases or the raw JSON for everything else. On a phone the three are
 * tabs.
 *
 * The stored spec is Vega-Lite, verbatim. The form writes one rather than
 * standing in front of it, so nothing the grammar can express is out of reach
 * and there is no house schema to keep in step with it.
 */
export function ChartEditor({
  initial,
  datasets,
}: {
  initial: ChartInput;
  datasets: DatasetOption[];
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<ChartInput>(initial);
  const [saved, setSaved] = React.useState<ChartInput>(initial);
  const [pane, setPane] = useTabParam<Pane>(["data", "chart", "spec"], "chart");
  const [specMode, setSpecMode] = React.useState<"form" | "json">("form");
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial.slug));
  const [pending, startTransition] = React.useTransition();
  const [preview, setPreview] = React.useState<string | null>(null);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  // Phone and laptop are separate renders, and a spec's `usermeta.narrow`
  // only shows on the phone one, so the editor has to be able to show both.
  const [previewWidth, setPreviewWidth] = React.useState<"wide" | "narrow">("wide");

  function set<K extends keyof ChartInput>(key: K, value: ChartInput[K]) {
    setValues((previous) => ({ ...previous, [key]: value }));
  }

  // Debounced so typing in the spec box does not fire a render per keystroke.
  React.useEffect(() => {
    const timer = setTimeout(async () => {
      let spec: unknown;
      try {
        spec = JSON.parse(values.spec);
      } catch (error) {
        setPreviewError(
          error instanceof Error ? error.message : "Invalid JSON",
        );
        return;
      }

      try {
        const response = await fetch("/admin/chart-preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            spec,
            bindings: values.bindings,
            breakpoint: previewWidth,
          }),
        });
        const body = (await response.json()) as { svg?: string; error?: string };
        if (!response.ok) {
          setPreviewError(body.error ?? "Could not render");
          return;
        }
        setPreview(body.svg ?? null);
        setPreviewError(null);
      } catch {
        setPreviewError("Preview request failed");
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [values.spec, values.bindings, previewWidth]);

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const draft = useLocalDraft(`admin-draft:chart:${initial.id ?? "new"}`, values, saved);

  function save() {
    const next = values;
    startTransition(async () => {
      const result = await upsertChart(next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(next);
      toast.success("Chart saved");
      if (!next.id && result.id) router.replace(`/admin/charts/${result.id}${window.location.search}`);
      else router.refresh();
    });
  }

  useShortcuts({ s: save });

  const bindings = Object.entries(values.bindings);
  const mainDataset = datasets.find(
    (dataset) => dataset.slug === values.bindings.main?.slug,
  );

  function applyStarter(mark: "line" | "bar" | "area" | "point") {
    if (!mainDataset) {
      toast.error("Bind a dataset named `main` first");
      return;
    }
    const [first, second] = mainDataset.columns;
    if (!first || !second) {
      toast.error("That dataset needs at least two columns");
      return;
    }

    const vlType = (column: ColumnDef) =>
      column.type === "number" || column.type === "integer"
        ? "quantitative"
        : column.type === "date"
          ? "temporal"
          : "nominal";

    const axis = (column: ColumnDef) => {
      const expression =
        column.format && column.format in LABEL_EXPRESSIONS
          ? LABEL_EXPRESSIONS[column.format as keyof typeof LABEL_EXPRESSIONS]
          : undefined;
      return {
        title: column.label,
        ...(expression ? { labelExpr: expression } : {}),
      };
    };

    set(
      "spec",
      JSON.stringify(
        {
          $schema: "https://vega.github.io/schema/vega-lite/v6.json",
          data: { name: "main" },
          mark: mark === "bar" ? { type: "bar", size: 24 } : { type: mark },
          encoding: {
            x: {
              field: first.key,
              type: vlType(first),
              axis: { ...axis(first), grid: false },
            },
            y: {
              field: second.key,
              type: vlType(second),
              axis: { ...axis(second), grid: true },
            },
          },
        },
        null,
        2,
      ),
    );
  }

  // The form edits the spec in place: it reads the mark and the x / y
  // fields out of the JSON and writes them back, leaving the rest alone.
  const parsed = React.useMemo(() => {
    try {
      return JSON.parse(values.spec) as Record<string, unknown>;
    } catch {
      return null;
    }
  }, [values.spec]);
  const markType = parsed
    ? typeof parsed.mark === "string"
      ? parsed.mark
      : ((parsed.mark as { type?: string } | undefined)?.type ?? "")
    : "";
  const encoding = (parsed?.encoding ?? {}) as Record<string, { field?: string } | undefined>;

  function setEncodingField(channel: "x" | "y" | "color", field: string) {
    if (!parsed) return;
    const next = { ...parsed, encoding: { ...encoding } } as Record<string, unknown> & {
      encoding: Record<string, unknown>;
    };
    if (!field) delete next.encoding[channel];
    else {
      const column = mainDataset?.columns.find((c) => c.key === field);
      const type =
        column?.type === "number" || column?.type === "integer"
          ? "quantitative"
          : column?.type === "date"
            ? "temporal"
            : "nominal";
      next.encoding[channel] = {
        ...(encoding[channel] ?? {}),
        field,
        type,
        ...(column && channel !== "color" ? { title: column.label } : {}),
      };
    }
    set("spec", JSON.stringify(next, null, 2));
  }

  const panes = [
    { value: "data" as const, label: "Data" },
    { value: "chart" as const, label: "Chart" },
    { value: "spec" as const, label: "Spec" },
  ];
  const columns = mainDataset?.columns ?? [];

  const dataPane = (
    <div className="px-4 sm:px-5">
      <DetailSection
        title="Datasets"
        note="by name in the spec"
      >
        {bindings.map(([name, binding]) => (
          <div key={name} className="grid grid-cols-1 gap-1.5 rounded-md border border-border/70 bg-background p-2.5">
            <div className="flex items-center gap-2">
              <Input
                aria-label="Binding name"
                value={name}
                onChange={(event) =>
                  setValues((previous) => {
                    const next = { ...previous.bindings };
                    delete next[name];
                    next[event.target.value] = binding;
                    return { ...previous, bindings: next };
                  })
                }
                className="h-8 w-28 font-mono text-xs"
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove ${name}`}
                className="ml-auto"
                onClick={() =>
                  setValues((previous) => {
                    const next = { ...previous.bindings };
                    delete next[name];
                    return { ...previous, bindings: next };
                  })
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
            <Select
              value={binding.slug}
              onValueChange={(slug) =>
                setValues((previous) => ({
                  ...previous,
                  bindings: { ...previous.bindings, [name]: { ...binding, slug } },
                }))
              }
            >
              <SelectTrigger className="h-8 w-full min-w-0 text-sm *:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate">
                <SelectValue placeholder="Choose a dataset" />
              </SelectTrigger>
              <SelectContent>
                {datasets.map((dataset) => (
                  <SelectItem key={dataset.slug} value={dataset.slug}>
                    {dataset.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          className="self-start"
          onClick={() =>
            setValues((previous) => ({
              ...previous,
              bindings: {
                ...previous.bindings,
                [Object.keys(previous.bindings).length === 0
                  ? "main"
                  : `data${Object.keys(previous.bindings).length + 1}`]: {
                  slug: datasets[0]?.slug ?? "",
                  version: null,
                },
              },
            }))
          }
        >
          <Plus className="size-4" /> Bind a dataset
        </Button>
      </DetailSection>
      {mainDataset ? (
        <DetailSection title="Columns" note={`in main · ${columns.length}`}>
          <ul className="grid gap-1 font-mono text-xs">
            {columns.map((column) => (
              <li key={column.key} className="flex items-baseline justify-between gap-3">
                <span className="truncate text-foreground">{column.key}</span>
                <span className="shrink-0 text-muted-foreground">
                  {column.type}
                  {column.format ? ` · ${column.format}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </DetailSection>
      ) : null}
    </div>
  );

  const chartPane = (
    <div className="flex flex-col gap-4 px-4 py-5 sm:px-6">
      <textarea
        aria-label="Title"
        rows={1}
        value={values.title}
        placeholder="Chart title"
        onChange={(event) => {
          set("title", event.target.value);
          if (!slugTouched) set("slug", slugify(event.target.value));
        }}
        className="field-sizing-content w-full resize-none bg-transparent font-serif text-[22px] leading-tight font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50"
      />
      <div className="flex justify-end">
        <Segmented
          value={previewWidth}
          onChange={setPreviewWidth}
          options={[
            { value: "wide", label: "Laptop" },
            { value: "narrow", label: "Phone" },
          ]}
        />
      </div>
      <div className="relative min-h-64 rounded-lg border border-border/70 bg-background p-3">
        {preview ? (
          <div
            className={
              "overflow-x-auto [&>svg]:h-auto [&>svg]:max-w-full" +
              (previewWidth === "narrow" ? " mx-auto max-w-[360px]" : "") +
              (previewError ? " opacity-40" : "")
            }
            dangerouslySetInnerHTML={{ __html: preview }}
          />
        ) : (
          <p className="grid h-56 place-items-center font-mono text-xs text-muted-foreground">
            The chart draws here once the spec renders.
          </p>
        )}
        {previewError ? (
          <p className="absolute inset-x-3 bottom-3 rounded-md border border-destructive/40 bg-background/95 p-2.5 font-mono text-xs break-words text-destructive">
            {previewError}
          </p>
        ) : null}
      </div>
      <Field label="Caption" aside="MDX can override it">
        <Textarea
          rows={2}
          value={values.caption}
          onChange={(event) => set("caption", event.target.value)}
          className="min-h-14 resize-none font-serif text-sm italic md:text-sm"
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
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
        <Field label="Status">
          <Segmented
            className="flex w-full [&>button]:flex-1"
            value={values.status}
            onChange={(status) => set("status", status)}
            options={[
              { value: "draft", label: "Draft" },
              { value: "published", label: "Live" },
              { value: "archived", label: "Archived" },
            ]}
          />
        </Field>
      </div>
      <p className="font-mono text-[11px] text-muted-foreground">
        In MDX: <code className="text-foreground">&lt;Chart slug=&quot;{values.slug || "…"}&quot; /&gt;</code>
      </p>
      {values.id ? (
        <div className="self-start">
          <DeleteButton
            label="Chart"
            description="Any article still referencing this slug will show a placeholder."
            action={() => deleteChart(values.id!)}
            redirectTo="/admin/charts"
          />
        </div>
      ) : null}
    </div>
  );

  const fieldSelect = (channel: "x" | "y" | "color", optional = false) => (
    <Select
      value={encoding[channel]?.field ?? (optional ? "__none" : "")}
      onValueChange={(field) => setEncodingField(channel, field === "__none" ? "" : field)}
      disabled={!parsed || columns.length === 0}
    >
      <SelectTrigger className="h-8 w-full font-mono text-xs">
        <SelectValue placeholder="column" />
      </SelectTrigger>
      <SelectContent>
        {optional ? <SelectItem value="__none">none</SelectItem> : null}
        {columns.map((column) => (
          <SelectItem key={column.key} value={column.key} className="font-mono text-xs">
            {column.key}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const specPane = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2 sm:px-5">
        <span className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
          Spec <span className="tracking-normal normal-case">· Vega-Lite v6</span>
        </span>
        <Segmented
          value={specMode}
          onChange={setSpecMode}
          options={[
            { value: "form", label: "Form" },
            { value: "json", label: "JSON" },
          ]}
        />
      </div>
      {specMode === "form" ? (
        <div className="px-4 sm:px-5">
          <DetailSection title="Mark" note="starts the spec over">
            <div className="grid grid-cols-4 gap-1.5">
              {(["line", "bar", "area", "point"] as const).map((mark) => (
                <Button
                  key={mark}
                  size="sm"
                  variant={markType === mark ? "default" : "outline"}
                  onClick={() => applyStarter(mark)}
                  className="font-mono text-xs"
                >
                  {mark}
                </Button>
              ))}
            </div>
          </DetailSection>
          <DetailSection title="Encoding" note={mainDataset ? "columns of main" : "bind main first"}>
            <Field label="x">{fieldSelect("x")}</Field>
            <Field label="y">{fieldSelect("y")}</Field>
            <Field label="colour">{fieldSelect("color", true)}</Field>
            {parsed && !parsed.encoding && Array.isArray(parsed.layer) ? (
              <p className="text-xs text-muted-foreground">
                This spec draws {(parsed.layer as unknown[]).length} layers, each with its own encoding. Edit them in JSON.
              </p>
            ) : null}
            {!parsed ? (
              <p className="text-xs text-destructive">The JSON doesn&apos;t parse, so the form is off. Fix it in JSON.</p>
            ) : null}
          </DetailSection>
          <p className="py-4 text-xs leading-relaxed text-muted-foreground">
            Size, padding, fonts and colours come from the site, so a spec shouldn&apos;t set them.
            Anything else the grammar can do goes in JSON.
          </p>
        </div>
      ) : (
        <textarea
          aria-label="Spec JSON"
          value={values.spec}
          onChange={(event) => set("spec", event.target.value)}
          spellCheck={false}
          className="min-h-[60vh] w-full flex-1 resize-none bg-transparent px-4 py-3 font-mono text-xs leading-relaxed outline-none sm:px-5"
        />
      )}
    </div>
  );

  return (
    <EditorShell
      label="Chart editor"
      tabs={panes}
      tab={pane}
      onTabChange={setPane}
      tabRowClassName="lg:hidden"
      header={
        <EditorHeader
          backHref="/admin/charts"
          backLabel="charts"
          title={values.title || "Untitled chart"}
          address={values.slug || "new"}
          status={saved.id ? saved.status : "draft"}
          dirty={dirty}
          savedNote={saved.id ? "saved" : "not saved yet"}
          onSave={save}
          saving={pending}
        />
      }
      notice={<DraftBanner draft={draft} onRestore={setValues} />}
    >
      {/* Three panes side by side on a laptop, each scrolling on its own;
          one at a time on a phone, picked by the tabs. */}
      <div className="grid min-h-0 flex-1 overflow-y-auto overscroll-contain bg-card/40 lg:grid-cols-[260px_minmax(0,1fr)_340px] lg:overflow-hidden">
        <div className={(pane === "data" ? "" : "hidden ") + "min-h-0 lg:block lg:overflow-y-auto lg:border-r lg:border-border/70"}>
          {dataPane}
        </div>
        <div className={(pane === "chart" ? "" : "hidden ") + "min-h-0 min-w-0 lg:block lg:overflow-y-auto"}>{chartPane}</div>
        <div className={(pane === "spec" ? "" : "hidden ") + "min-h-0 lg:block lg:overflow-y-auto lg:border-l lg:border-border/70"}>
          {specPane}
        </div>
      </div>
    </EditorShell>
  );
}
