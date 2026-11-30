"use server";

// Admin writes for datasets and charts: thin wrappers over lib/ops/charts,
// which the admin MCP runs too.

import type { z } from "zod";

import type { ActionResult as Result } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/run";
import type { DatasetPayload } from "@/lib/charts/dataset";
import * as charts from "@/lib/ops/charts";
import type { Operation } from "@/lib/ops/define";

// A declared alias, not a re-export: a "use server" file may only export
// async functions, and a type re-export is compiled as a value.
export type ActionResult = Result;

const run = (op: unknown, input: unknown, fallback: string) =>
  runAction(op as Operation, input, fallback);

export type DatasetInput = z.infer<typeof charts.datasetSchema> & { id?: string };

export async function upsertDataset(input: DatasetInput): Promise<ActionResult> {
  return run(charts.saveDataset, input, "Could not save the dataset");
}

export type ImportInput = {
  datasetId: string;
  payload: DatasetPayload;
  sourceName?: string;
  note?: string;
};

/** Append a version and point the dataset at it; identical data imports nothing. */
export async function importDatasetVersion(input: ImportInput): Promise<ActionResult> {
  return run(charts.importDatasetVersion, input, "Could not import the data");
}

export async function rollbackDataset(datasetId: string, versionId: string): Promise<ActionResult> {
  return run(charts.rollbackDataset, { datasetId, versionId }, "Could not switch version");
}

export async function deleteDataset(id: string): Promise<ActionResult> {
  return run(charts.deleteDataset, { id }, "Could not delete the dataset");
}

export type ChartInput = Omit<z.input<typeof charts.chartSchema>, "spec" | "bindings"> & {
  id?: string;
  /** Raw JSON from the editor, so a syntax error is reported as one. */
  spec: string;
  bindings: Record<string, { slug: string; version: number | null }>;
};

export async function upsertChart(input: ChartInput): Promise<ActionResult> {
  return run(charts.saveChart, input, "Could not save the chart");
}

export async function deleteChart(id: string): Promise<ActionResult> {
  return run(charts.deleteChart, { id }, "Could not delete the chart");
}
