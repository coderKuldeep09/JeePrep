import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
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
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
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
    <AppShell user={user}>
      <PaperOmsWorkspace
        paper={paper}
        initialOmrView={initialOmrView}
        initialSessionId={initialSessionId}
      />
    </AppShell>
  );
}
