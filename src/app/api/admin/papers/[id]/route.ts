import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import type { PyqPaper } from "@/types";

const UpdatePaperSchema = z.object({
  year: z.number().int().min(2002).max(2026),
  exam_name: z.string().trim().min(2).max(60),
  title: z.string().trim().min(3).max(200),
  session_or_mode: z.string().trim().min(1).max(120),
  pdf_url: z.string().trim().url(),
  drive_file_id: z.string().trim().min(3).max(120),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const paperId = Number(id);
  if (!Number.isInteger(paperId) || paperId <= 0) {
    return NextResponse.json({ error: "Invalid paper ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = UpdatePaperSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid paper data" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const existing = await db.queryOne<{ id: number }>("SELECT id FROM pyq_papers WHERE id = ?", [paperId]);
    if (!existing) {
      return NextResponse.json({ error: "Paper not found" }, { status: 404 });
    }

    const p = parsed.data;
    await db.execute(
      `UPDATE pyq_papers
       SET year = ?, exam_name = ?, title = ?, session_or_mode = ?, pdf_url = ?, drive_file_id = ?
       WHERE id = ?`,
      [p.year, p.exam_name, p.title, p.session_or_mode, p.pdf_url, p.drive_file_id, paperId]
    );
    const updated = await db.queryOne<PyqPaper>("SELECT * FROM pyq_papers WHERE id = ?", [paperId]);
    await recordAdminAudit(db, admin.id, "UPDATE", "pyq_paper", paperId, `${p.year} · ${p.title}`);

    return NextResponse.json({ paper: updated });
  } catch (err) {
    console.error("Admin update paper error:", err);
    return NextResponse.json({ error: "Failed to update PYQ paper" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const paperId = Number(id);
  if (!Number.isInteger(paperId) || paperId <= 0) {
    return NextResponse.json({ error: "Invalid paper ID" }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.queryOne<{ id: number; title: string }>(
    "SELECT id, title FROM pyq_papers WHERE id = ?",
    [paperId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Paper not found" }, { status: 404 });
  }

  await db.execute("DELETE FROM pyq_papers WHERE id = ?", [paperId]);
  await recordAdminAudit(db, admin.id, "DELETE", "pyq_paper", paperId, existing.title);

  return NextResponse.json({ ok: true, id: paperId });
}
