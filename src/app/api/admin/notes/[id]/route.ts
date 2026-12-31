import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import type { StudyNote } from "@/types";

const UpdateNoteSchema = z.object({
  subject: z.enum(["Physics", "Chemistry", "Mathematics"]),
  unit: z.string().trim().min(1).max(120),
  title: z.string().trim().min(2).max(180),
  chapters: z.string().trim().min(2).max(1000),
  pages: z.number().int().min(1).max(2000),
  drive_file_id: z.string().trim().min(3).max(120),
  pdf_url: z.string().trim().url(),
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
  const noteId = Number(id);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = UpdateNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid note payload" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const existing = await db.queryOne<{ id: number }>("SELECT id FROM study_notes WHERE id = ?", [noteId]);
    if (!existing) {
      return NextResponse.json({ error: "Study note not found" }, { status: 404 });
    }

    const n = parsed.data;
    await db.execute(
      `UPDATE study_notes
       SET subject = ?, unit = ?, title = ?, chapters = ?, pages = ?, drive_file_id = ?, pdf_url = ?
       WHERE id = ?`,
      [n.subject, n.unit, n.title, n.chapters, n.pages, n.drive_file_id, n.pdf_url, noteId]
    );
    const updated = await db.queryOne<StudyNote>("SELECT * FROM study_notes WHERE id = ?", [noteId]);
    await recordAdminAudit(db, admin.id, "UPDATE", "study_note", noteId, `${n.subject} · ${n.title}`);

    return NextResponse.json({ note: updated });
  } catch (err) {
    console.error("Admin update note error:", err);
    return NextResponse.json({ error: "Failed to update study note" }, { status: 400 });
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
  const noteId = Number(id);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.queryOne<{ id: number; title: string }>(
    "SELECT id, title FROM study_notes WHERE id = ?",
    [noteId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Study note not found" }, { status: 404 });
  }

  await db.execute("DELETE FROM study_notes WHERE id = ?", [noteId]);
  await recordAdminAudit(db, admin.id, "DELETE", "study_note", noteId, existing.title);

  return NextResponse.json({ ok: true, id: noteId });
}
