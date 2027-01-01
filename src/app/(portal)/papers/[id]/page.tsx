import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireUserOrRedirect } from "@/lib/auth";
import { PaperOmsWorkspace } from "@/components/PaperOmsWorkspace";
import type { PyqPaper } from "@/types";

export const dynamic = "force-dynamic";

export default async function PaperWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string; sessionId?: string }>;
}) {
  await ensureSeeded();
  const { id } = await params;
  await requireUserOrRedirect(`/papers/${id}`);

  const query = await searchParams;
  const paperId = Number(id);
  if (!Number.isInteger(paperId) || paperId <= 0) notFound();

  const db = await getDb();
  const paper = await db.queryOne<PyqPaper>("SELECT * FROM pyq_papers WHERE id = ?", [paperId]);
  if (!paper) notFound();

  const initialOmrView = query.view === "sheet" ? "SHEET" : "SINGLE";
  const initialSessionId =
    query.sessionId && Number.isInteger(Number(query.sessionId)) && Number(query.sessionId) > 0
      ? Number(query.sessionId)
      : null;

  return (
    <PaperOmsWorkspace
      paper={paper}
      initialOmrView={initialOmrView}
      initialSessionId={initialSessionId}
    />
  );
}
