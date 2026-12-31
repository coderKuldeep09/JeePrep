import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import type { PyqPaper } from "@/types";

const PaperSchema = z.object({
  year: z.number().int().min(2002).max(2026),
  exam_name: z.string().trim().min(2).max(60),
  title: z.string().trim().min(3).max(200),
  session_or_mode: z.string().trim().min(1).max(120),
  pdf_url: z.string().trim().url(),
  drive_file_id: z.string().trim().min(3).max(120),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = await getDb();
  const url = new URL(req.url);
  const year = url.searchParams.get("year");
  const search = url.searchParams.get("search")?.trim();

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (year && year !== "All" && Number.isInteger(Number(year))) {
    where.push("year = ?");
    params.push(Number(year));
  }
  if (search) {
    where.push("(LOWER(title) LIKE LOWER(?) OR LOWER(session_or_mode) LIKE LOWER(?))");
    const like = `%${search}%`;
    params.push(like, like);
  }

  const papers = await db.queryAll<PyqPaper>(
    `SELECT * FROM pyq_papers ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY year DESC, id DESC`,
    params
  );

  return NextResponse.json({ papers });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = PaperSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid paper payload" },
        { status: 400 }
      );
    }

    const p = parsed.data;
    const db = await getDb();
    const newId = await db.insertAndGetId(
      `INSERT INTO pyq_papers (year, exam_name, title, session_or_mode, pdf_url, drive_file_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [p.year, p.exam_name, p.title, p.session_or_mode, p.pdf_url, p.drive_file_id]
    );
    const created = await db.queryOne<PyqPaper>("SELECT * FROM pyq_papers WHERE id = ?", [newId]);
    await recordAdminAudit(db, admin.id, "CREATE", "pyq_paper", newId, `${p.year} · ${p.title}`);

    return NextResponse.json({ paper: created }, { status: 201 });
  } catch (err) {
    console.error("Admin create paper error:", err);
    return NextResponse.json({ error: "Failed to add PYQ paper (URL may already exist)" }, { status: 400 });
  }
}
