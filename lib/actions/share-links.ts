"use server";

import type { z } from "zod";

import type { ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/run";
import type { Operation } from "@/lib/ops/define";
import * as site from "@/lib/ops/site";

export async function createShareLink(input: z.input<typeof site.linkSchema>): Promise<ActionResult> {
  return runAction(site.createShareLink as unknown as Operation, input, "Could not make the link");
}

export async function deleteShareLink(id: string): Promise<ActionResult> {
  return runAction(site.deleteShareLink as unknown as Operation, { id }, "Could not delete the link");
}
