import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import type { StudyNote } from "@/types";

export async function GET(req: Request) {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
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
    where.push(
      "(LOWER(title) LIKE LOWER(?) OR LOWER(chapters) LIKE LOWER(?) OR LOWER(unit) LIKE LOWER(?))"
    );
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const sql = `SELECT id, subject, unit, title, chapters, pages, drive_file_id, pdf_url, created_at
               FROM study_notes ${where.length > 0 ? "WHERE " + where.join(" AND ") : ""}
               ORDER BY subject ASC, id ASC`;
  const notes = await db.queryAll<StudyNote>(sql, params);

  return NextResponse.json({ notes });
}
