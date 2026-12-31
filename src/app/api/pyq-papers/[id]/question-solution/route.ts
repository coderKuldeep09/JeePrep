import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { findPaperQuestionSolution } from "@/lib/pyq-pdf-service";
import type { PyqPaper, Subject } from "@/types";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { id } = await context.params;
  const paperId = Number(id);
  if (!Number.isInteger(paperId) || paperId <= 0) {
    return NextResponse.json({ error: "Invalid paper ID" }, { status: 400 });
  }

  const url = new URL(req.url);
  const qNum = Number(url.searchParams.get("qNum") || "0");
  const subjectParam = url.searchParams.get("subject") as Subject | null;
  if (!Number.isInteger(qNum) || qNum <= 0 || qNum > 150) {
    return NextResponse.json({ error: "Invalid question number" }, { status: 400 });
  }

  const db = await getDb();
  const paper = await db.queryOne<PyqPaper>(
    "SELECT * FROM pyq_papers WHERE id = ?",
    [paperId]
  );
  if (!paper) {
    return NextResponse.json({ error: "PYQ paper not found" }, { status: 404 });
  }

  try {
    const result = await findPaperQuestionSolution(
      db,
      paper,
      qNum,
      subjectParam ?? undefined
    );
    return NextResponse.json({
      paperId: paper.id,
      paperTitle: paper.title,
      questionsPdfUrl: `/api/pyq-papers/${paper.id}/pdf?part=questions`,
      answerKeyPdfUrl: `/api/pyq-papers/${paper.id}/pdf?part=answer-key`,
      ...result,
    });
  } catch (err) {
    console.error("Question solution lookup error:", err);
    return NextResponse.json(
      { error: "Failed to load solution for this question" },
      { status: 500 }
    );
  }
}
