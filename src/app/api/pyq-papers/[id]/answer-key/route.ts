import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { parsePaperPdf } from "@/lib/pyq-pdf-service";

export async function GET(
  _req: Request,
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

  const db = await getDb();
  const paper = await db.queryOne<{
    id: number;
    title: string;
    year: number;
    session_or_mode: string;
    pdf_url: string;
    drive_file_id: string;
  }>(
    "SELECT id, title, year, session_or_mode, pdf_url, drive_file_id FROM pyq_papers WHERE id = ?",
    [paperId]
  );

  if (!paper) {
    return NextResponse.json({ error: "PYQ paper not found" }, { status: 404 });
  }

  try {
    const parsed = await parsePaperPdf(paper.drive_file_id, paper);
    return NextResponse.json({
      paperId: paper.id,
      title: paper.title,
      totalPages: parsed.totalPages,
      answerKeyStartPage: parsed.answerKeyStartPage + 1,
      keys: parsed.answerKeys,
      keyCount: Object.keys(parsed.answerKeys).length,
      answerKeyPdfUrl: `/api/pyq-papers/${paper.id}/pdf?part=answer-key`,
    });
  } catch (err) {
    console.error("Extract answer key error:", err);
    return NextResponse.json(
      { error: "Could not extract Answer Key from PDF" },
      { status: 502 }
    );
  }
}
