import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { splitPaperPdf } from "@/lib/pyq-pdf-service";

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

  const db = await getDb();
  const paper = await db.queryOne<{
    id: number;
    year: number;
    session_or_mode: string;
    title: string;
    drive_file_id: string;
  }>(
    "SELECT id, year, session_or_mode, title, drive_file_id FROM pyq_papers WHERE id = ?",
    [paperId]
  );

  if (!paper) {
    return NextResponse.json({ error: "PYQ paper not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const rawPart = url.searchParams.get("part") || "questions";
  const part =
    rawPart === "answer-key" || rawPart === "full" ? rawPart : "questions";

  try {
    const { pdfBytes } = await splitPaperPdf(paper.drive_file_id, part, paper);
    const safeName = paper.drive_file_id.replace(/[^a-zA-Z0-9_-]/g, "");
    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${safeName}-${part}.pdf"`,
        "Cache-Control": "public, max-age=86400",
        "X-Paper-Part": part,
      },
    });
  } catch (err) {
    console.error("Split PDF error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Unable to load PDF (${err.message})`
            : "Unable to load PDF from Drive",
      },
      { status: 502 }
    );
  }
}
