import { notFound } from "next/navigation";

import { RecordEditor } from "@/components/proto/record-editor";
import { RECORDS, type Rec } from "@/components/proto/records";

const BLANK: Rec = { id: "new", title: "", line: "", kind: "project", date: "2026-12" };

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rec = id === "new" ? BLANK : RECORDS.find((r) => r.id === id);
  if (!rec) notFound();
  return <RecordEditor initial={rec} />;
}
