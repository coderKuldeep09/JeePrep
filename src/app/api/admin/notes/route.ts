import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import type { StudyNote } from "@/types";

const NoteSchema = z.object({
  subject: z.enum(["Physics", "Chemistry", "Mathematics"]),
  unit: z.string().trim().min(1).max(120),
  title: z.string().trim().min(2).max(180),
  chapters: z.string().trim().min(2).max(1000),
  pages: z.number().int().min(1).max(2000),
  drive_file_id: z.string().trim().min(3).max(120),
  pdf_url: z.string().trim().url(),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = await getDb();
  const url = new URL(req.url);
  const subject = url.searchParams.get("subject");
  const search = url.searchParams.get("search")?.trim();

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (subject && subject !== "All") {
    where.push("subject = ?");
    params.push(subject);
  }
  if (search) {
    where.push("(LOWER(title) LIKE LOWER(?) OR LOWER(chapters) LIKE LOWER(?) OR LOWER(unit) LIKE LOWER(?))");
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const notes = await db.queryAll<StudyNote>(
    `SELECT * FROM study_notes ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY subject ASC, id DESC`,
    params
  );

  return NextResponse.json({ notes });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = NoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid study note payload" },
        { status: 400 }
      );
    }

    const n = parsed.data;
    const db = await getDb();
    const newId = await db.insertAndGetId(
      `INSERT INTO study_notes (subject, unit, title, chapters, pages, drive_file_id, pdf_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [n.subject, n.unit, n.title, n.chapters, n.pages, n.drive_file_id, n.pdf_url, new Date().toISOString()]
    );
    const created = await db.queryOne<StudyNote>("SELECT * FROM study_notes WHERE id = ?", [newId]);
    await recordAdminAudit(db, admin.id, "CREATE", "study_note", newId, `${n.subject} · ${n.title}`);

    return NextResponse.json({ note: created }, { status: 201 });
  } catch (err) {
    console.error("Admin create note error:", err);
    return NextResponse.json({ error: "Failed to add study note (URL may already exist)" }, { status: 400 });
  }
}
