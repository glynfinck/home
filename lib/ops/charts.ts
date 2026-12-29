import "server-only";

import { z } from "zod";

import { canonicalChecksum, datasetPayloadSchema, rowCount } from "@/lib/charts/dataset";
import { assertRenderableSpec, compileSpec } from "@/lib/charts/render";
import { specForBreakpoint } from "@/lib/charts/responsive";
import {
  adminDatasetUsage,
  adminGetChart,
  adminGetDataset,
  adminListCharts,
  adminListDatasets,
} from "@/lib/data/admin";
import { CACHE_TAGS } from "@/lib/data/settings";
import { slugify } from "@/lib/format";
import {
  OpError,
  dbError,
  defineOp,
  defined,
  idSchema,
  parseOr,
  saveInput,
  slugSchema,
  statusSchema,
  type OpContext,
  type Revalidate,
} from "@/lib/ops/define";
import type { Json } from "@/types/database";

// Datasets (versioned numbers) and charts (Vega-Lite specs bound to
// datasets by slug). Every path that changes what a figure draws also
// revalidates the article pages, because charts are embedded in post bodies
// and their cached HTML would otherwise keep the old numbers.

const FIGURE_PATHS: Revalidate["paths"] = [
  { path: "/blog/[slug]", type: "page" },
  { path: "/research/[slug]", type: "page" },
];

const figures = (tags: string[]): Revalidate => ({ tags, paths: FIGURE_PATHS });

async function datasetBy({ supabase }: OpContext, id?: string, slug?: string) {
  const { data, error } = id
    ? await supabase.from("datasets").select("id, slug").eq("id", id).maybeSingle()
    : await supabase.from("datasets").select("id, slug").eq("slug", slug!).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new OpError("No such dataset");
  return data;
}

const datasetRef = z
  .object({ id: idSchema.optional(), slug: z.string().trim().optional() })
  .refine((v) => v.id || v.slug, "Give an id or a slug");

/* ------------------------------ datasets -------------------------------- */

export const datasetSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1, "Name is required"),
  description: z.string().trim(),
  source: z.string().trim().describe("Where the numbers come from"),
  status: statusSchema,
});

export const listDatasets = defineOp({
  name: "list_datasets",
  about: "List every dataset: id, slug, name, status, how many versions and the served version's row count",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => ({ data: { datasets: await adminListDatasets(supabase) } }),
});

export const getDataset = defineOp({
  name: "get_dataset",
  about:
    "Read one dataset by id or slug: its details, version history, the served version's columns and the charts that draw it. Set includeData for the served rows too",
  effect: "read",
  permission: "admin:read",
  input: z
    .object({
      id: idSchema.optional(),
      slug: z.string().trim().optional(),
      includeData: z.boolean().default(false).describe("Also return the served version's data columns"),
    })
    .refine((v) => v.id || v.slug, "Give an id or a slug"),
  run: async (ctx, { id, slug, includeData }) => {
    const ref = await datasetBy(ctx, id, slug);
    const [dataset, usedBy] = await Promise.all([
      adminGetDataset(ref.id, ctx.supabase),
      adminDatasetUsage(ref.id, ctx.supabase),
    ]);
    if (!dataset) throw new OpError("No such dataset");
    const current = dataset.current
      ? includeData
        ? dataset.current
        : { id: dataset.current.id, version: dataset.current.version, columns: dataset.current.columns }
      : null;
    return { data: { ...dataset, current, usedBy } };
  },
});

export const saveDataset = defineOp({
  name: "save_dataset",
  about:
    "Create a dataset, or change one's details by id giving only the fields that change. The numbers themselves go in with import_dataset_version",
  effect: "write",
  permission: "charts:write",
  input: saveInput(datasetSchema),
  run: async ({ supabase }, { id, ...given }) => {
    let current: Partial<z.infer<typeof datasetSchema>> = { description: "", source: "", status: "draft" };
    if (id) {
      const { data: d, error } = await supabase.from("datasets").select("*").eq("id", id).maybeSingle();
      if (error) throw dbError(error);
      if (!d) throw new OpError("No such dataset");
      current = { slug: d.slug, name: d.name, description: d.description ?? "", source: d.source ?? "", status: d.status };
    }
    const merged = { ...current, ...defined(given) };
    if (!merged.slug && merged.name) merged.slug = slugify(merged.name);
    const fields = parseOr(datasetSchema, merged);
    const row = { ...fields, description: fields.description || null, source: fields.source || null };

    const query = id
      ? supabase.from("datasets").update(row).eq("id", id).select("id, slug")
      : supabase.from("datasets").insert(row).select("id, slug");
    const { data, error } = await query.single();
    if (error) throw dbError(error, { "23505": "Slug already in use" });
    return {
      data,
      revalidate: figures([CACHE_TAGS.datasets, CACHE_TAGS.dataset(data.slug), CACHE_TAGS.charts]),
    };
  },
});

/**
 * Append a version and point the dataset at it. Identical data is a no-op
 * rather than a new version: the checksum decides, so re-running a generator
 * whose output has not changed does not fill the history with duplicates.
 */
export const importDatasetVersion = defineOp({
  name: "import_dataset_version",
  about:
    "Import new numbers into a dataset as its next version and serve them. The payload is columnar: columns (each with a key, label and type) and data (one array per column key). Identical data imports nothing. Earlier versions stay, for rollback_dataset",
  effect: "write",
  permission: "charts:write",
  additive: true,
  input: z.object({
    datasetId: idSchema,
    payload: datasetPayloadSchema,
    sourceName: z.string().trim().optional().describe("The file or script the numbers came from"),
    note: z.string().trim().optional(),
  }),
  run: async ({ supabase, user }, { datasetId, payload, sourceName, note }) => {
    const { data: dataset, error: datasetError } = await supabase
      .from("datasets")
      .select("id, slug, current_version_id")
      .eq("id", datasetId)
      .single();
    if (datasetError) throw dbError(datasetError);

    const checksum = await canonicalChecksum(payload);
    const { data: versions, error: versionsError } = await supabase
      .from("dataset_versions")
      .select("id, version, checksum")
      .eq("dataset_id", datasetId)
      .order("version", { ascending: false });
    if (versionsError) throw dbError(versionsError);

    const current = versions?.find((v) => v.id === dataset.current_version_id);
    if (current?.checksum === checksum) {
      return { data: { id: current.id, version: current.version }, message: "Identical data, nothing imported" };
    }

    const nextVersion = (versions?.[0]?.version ?? 0) + 1;
    const { data: created, error } = await supabase
      .from("dataset_versions")
      .insert({
        dataset_id: datasetId,
        version: nextVersion,
        columns: payload.columns,
        data: payload.data,
        row_count: rowCount(payload),
        checksum,
        source_name: sourceName || null,
        note: note || null,
        created_by: user.id,
      })
      .select("id")
      .single();
    if (error) throw dbError(error);

    const { error: pointerError } = await supabase
      .from("datasets")
      .update({ current_version_id: created.id })
      .eq("id", datasetId);
    if (pointerError) throw dbError(pointerError);

    return {
      data: { id: created.id, version: nextVersion },
      message: `Imported as version ${nextVersion}`,
      revalidate: figures([CACHE_TAGS.datasets, CACHE_TAGS.dataset(dataset.slug), CACHE_TAGS.charts]),
    };
  },
});

export const rollbackDataset = defineOp({
  name: "rollback_dataset",
  about: "Serve an earlier version of a dataset (from get_dataset's versions). Nothing is deleted, so it can be switched back",
  effect: "write",
  permission: "charts:write",
  input: z.object({ datasetId: idSchema, versionId: idSchema }),
  run: async ({ supabase }, { datasetId, versionId }) => {
    // Checked rather than trusted: a version id from another dataset would
    // otherwise point a dataset at data that was never imported into it.
    const { data: version, error: versionError } = await supabase
      .from("dataset_versions")
      .select("id, version, dataset_id")
      .eq("id", versionId)
      .eq("dataset_id", datasetId)
      .maybeSingle();
    if (versionError) throw dbError(versionError);
    if (!version) throw new OpError("That version is not in this dataset");

    const { data, error } = await supabase
      .from("datasets")
      .update({ current_version_id: versionId })
      .eq("id", datasetId)
      .select("slug")
      .single();
    if (error) throw dbError(error);
    return {
      data: { id: datasetId, version: version.version },
      message: `Serving version ${version.version}`,
      revalidate: figures([CACHE_TAGS.datasets, CACHE_TAGS.dataset(data.slug), CACHE_TAGS.charts]),
    };
  },
});

export const deleteDataset = defineOp({
  name: "delete_dataset",
  about: "Delete a dataset and every version of it for good. Refused while a chart still draws it",
  effect: "write",
  permission: "charts:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { data: dataset } = await supabase.from("datasets").select("slug").eq("id", id).maybeSingle();
    const { error } = await supabase.from("datasets").delete().eq("id", id);
    // The FK from chart_datasets is `on delete restrict` precisely so this
    // cannot orphan a published figure.
    if (error) throw dbError(error, { "23503": "A chart still uses this dataset. Delete the chart first." });
    return {
      data: { id },
      revalidate: figures([
        CACHE_TAGS.datasets,
        ...(dataset ? [CACHE_TAGS.dataset(dataset.slug)] : []),
        CACHE_TAGS.charts,
      ]),
    };
  },
});

/* ------------------------------- charts --------------------------------- */

const bindingSchema = z.object({
  slug: slugSchema.describe("The dataset's slug"),
  version: z.number().int().positive().nullable().default(null).describe("Pin a version; null follows the served one"),
});

export const chartSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(1, "Title is required"),
  caption: z.string().trim(),
  /** Raw JSON from the editor, or an object from MCP. */
  spec: z
    .union([z.string().min(1, "A spec is required"), z.record(z.string(), z.unknown())])
    .describe(
      "A Vega-Lite spec without data (as JSON text or an object); data comes from bindings. " +
        "Phones get a 360px copy: usermeta.narrow is a JSON merge patch applied to that copy only " +
        "(on arrays such as layer, {\"2\": null} removes an element and an index past the end appends one; " +
        "padding widens the margins), and usermeta.legend {items: [{label, symbol?, mark?: line|dashed|dot|bar|rule, color?}], on?: narrow|always} " +
        "draws a key under the plot, by default on phones only. " +
        "House style: no axis titles (title: null); y labels sit inside the plot and the top one carries the unit " +
        "(labelExpr such as \"datum.value === 2000 ? '$2k net' : ...\"); label line ends directly instead of a legend; " +
        "for a hover crosshair add an opacity-0 point layer with a nearest-x `hover` param and the tooltip, " +
        "plus a rule and focus dots filtered on {param: 'hover', empty: false}",
    ),
  bindings: z
    .record(z.string(), bindingSchema)
    .describe("Named data sources the spec reads, each bound to a dataset by slug"),
  status: statusSchema,
});

export const listCharts = defineOp({
  name: "list_charts",
  about: "List every chart: id, slug, title, status and whether it is interactive. Embed one in MDX with <Chart slug=\"…\" />",
  effect: "read",
  permission: "admin:read",
  input: z.object({}),
  run: async ({ supabase }) => ({ data: { charts: await adminListCharts(supabase) } }),
});

export const getChart = defineOp({
  name: "get_chart",
  about: "Read one chart in full, by id or slug: its Vega-Lite spec, caption and dataset bindings",
  effect: "read",
  permission: "admin:read",
  input: datasetRef,
  run: async ({ supabase }, { id, slug }) => {
    const { data, error } = id
      ? await supabase.from("charts").select("*").eq("id", id).maybeSingle()
      : await supabase.from("charts").select("*").eq("slug", slug!).maybeSingle();
    if (error) throw dbError(error);
    if (!data) throw new OpError("No such chart");
    return { data };
  },
});

export const saveChart = defineOp({
  name: "save_chart",
  about:
    "Create a chart, or change one by id giving only the fields that change. The spec must compile with Vega-Lite and every bound dataset must exist",
  effect: "write",
  permission: "charts:write",
  input: saveInput(chartSchema),
  run: async ({ supabase }, { id, ...given }) => {
    let current: Partial<z.infer<typeof chartSchema>> = { caption: "", bindings: {}, status: "draft" };
    if (id) {
      const c = await adminGetChart(id, supabase);
      if (!c) throw new OpError("No such chart");
      current = {
        slug: c.slug,
        title: c.title,
        caption: c.caption ?? "",
        spec: c.spec as Record<string, unknown>,
        bindings: c.bindings as z.infer<typeof chartSchema>["bindings"],
        status: c.status,
      };
    }
    const merged = { ...current, ...defined(given) };
    if (!merged.slug && merged.title) merged.slug = slugify(merged.title);
    const { spec: specSource, bindings, ...fields } = parseOr(chartSchema, merged);

    let spec: Record<string, unknown>;
    if (typeof specSource === "string") {
      try {
        spec = JSON.parse(specSource) as Record<string, unknown>;
      } catch (error) {
        throw new OpError(`The spec is not valid JSON: ${error instanceof Error ? error.message : "parse error"}`);
      }
    } else {
      spec = specSource;
    }

    // Compiling is the validation, because it is exactly what the renderer
    // will do. It is not exhaustive: Vega-Lite rejects structural problems
    // but tolerates some field-level ones; the editor's live preview catches
    // those, and renders through this same path.
    try {
      // The phone layout (`usermeta.narrow`) is a second spec in all but
      // name, so it is held to the same check.
      for (const breakpoint of ["wide", "narrow"] as const) {
        const drawn = specForBreakpoint(spec, breakpoint);
        assertRenderableSpec(drawn);
        compileSpec({ ...drawn, data: { values: [] }, width: 100, height: 100 });
      }
    } catch (error) {
      throw new OpError(`The spec will not compile: ${error instanceof Error ? error.message : String(error)}`);
    }

    const slugs = [...new Set(Object.values(bindings).map((b) => b.slug))];
    const { data: datasets, error: datasetError } = await supabase
      .from("datasets")
      .select("id, slug")
      .in("slug", slugs.length > 0 ? slugs : ["__none__"]);
    if (datasetError) throw dbError(datasetError);
    const missing = slugs.filter((slug) => !(datasets ?? []).some((d) => d.slug === slug));
    if (missing.length > 0) throw new OpError(`No such dataset: ${missing.join(", ")}`);

    const row = {
      ...fields,
      caption: fields.caption || null,
      // jsonb columns; already parsed and validated above.
      spec: spec as Json,
      bindings: bindings as Json,
      // Derived rather than asked for: a spec with parameters ships a control.
      interactive: Array.isArray(spec.params) && spec.params.length > 0,
    };

    const query = id
      ? supabase.from("charts").update(row).eq("id", id).select("id, slug")
      : supabase.from("charts").insert(row).select("id, slug");
    const { data, error } = await query.single();
    if (error) throw dbError(error, { "23505": "Slug already in use" });

    // `chart_datasets` mirrors `bindings`; it exists so the FK can refuse to
    // delete a dataset a figure still draws.
    await supabase.from("chart_datasets").delete().eq("chart_id", data.id);
    if (datasets && datasets.length > 0) {
      const { error: linkError } = await supabase
        .from("chart_datasets")
        .insert(datasets.map((d) => ({ chart_id: data.id, dataset_id: d.id })));
      if (linkError) throw dbError(linkError);
    }
    return { data, revalidate: figures([CACHE_TAGS.charts, CACHE_TAGS.chart(data.slug)]) };
  },
});

export const deleteChart = defineOp({
  name: "delete_chart",
  about: "Delete a chart for good. Posts that embed it show a chart error until it is taken out of their MDX",
  effect: "write",
  permission: "charts:write",
  destructive: true,
  input: z.object({ id: idSchema }),
  run: async ({ supabase }, { id }) => {
    const { data: chart } = await supabase.from("charts").select("slug").eq("id", id).maybeSingle();
    const { error } = await supabase.from("charts").delete().eq("id", id);
    if (error) throw dbError(error);
    return {
      data: { id },
      revalidate: figures([CACHE_TAGS.charts, ...(chart ? [CACHE_TAGS.chart(chart.slug)] : [])]),
    };
  },
});
