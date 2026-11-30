import type { Metadata } from "next";

import { ApprovalCard, type ApprovalView } from "@/components/site/approval-card";
import { describeRequest } from "@/lib/mcp/describe";
import { operationByName } from "@/lib/ops";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Approve a change",
  robots: { index: false, follow: false },
};

/**
 * glyn.dev/approve/<id>: where an MCP client (Claude) sends Glyn to approve
 * a request it can't undo, such as a delete (lib/mcp/approvals.ts). Signs
 * in in place, says what would go, and Approve or Decline.
 */
export default async function ApprovePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let view: ApprovalView;
  if (!user) {
    view = { kind: "signed-out" };
  } else {
    const valid = /^[0-9a-f-]{36}$/i.test(id);
    const { data: row } = valid
      ? await createAdminClient()
          .from("mcp_approvals")
          .select("*")
          .eq("id", id)
          .eq("user_id", user.id)
          .maybeSingle()
      : { data: null };
    if (!row) {
      view = { kind: "gone" };
    } else {
      const input = (row.input ?? {}) as Record<string, unknown>;
      const op = operationByName(row.operation);
      view = {
        kind: "ask",
        id: row.id,
        about: op?.about ?? row.operation,
        operation: row.operation,
        what: await describeRequest(row.operation, input),
        input,
        state: row.approved_at
          ? "approved"
          : row.declined_at
            ? "declined"
            : new Date(row.expires_at) < new Date()
              ? "expired"
              : "waiting",
      };
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
      <ApprovalCard id={id} view={view} />
    </div>
  );
}
