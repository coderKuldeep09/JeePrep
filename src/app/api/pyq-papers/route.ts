import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import type { PyqPaper } from "@/types";

export async function GET(req: Request) {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const db = await getDb();
  const url = new URL(req.url);

  const year = url.searchParams.get("year");
  const exam = url.searchParams.get("exam");
  const search = url.searchParams.get("search")?.trim();

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (year && year !== "All") {
    where.push("year = ?");
    params.push(Number(year));
  }
  if (exam && exam !== "All") {
    where.push("exam_name = ?");
    params.push(exam);
  }
  if (search) {
    where.push(
      "(LOWER(title) LIKE LOWER(?) OR LOWER(session_or_mode) LIKE LOWER(?) OR CAST(year AS TEXT) LIKE ?)"
    );
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const sql = `SELECT * FROM pyq_papers ${
    where.length > 0 ? "WHERE " + where.join(" AND ") : ""
  } ORDER BY year DESC, id ASC`;

  const papers = await db.queryAll<PyqPaper>(sql, params);
  const yearsRows = await db.queryAll<{ year: number; count: number | string }>(
    "SELECT year, COUNT(*) as count FROM pyq_papers GROUP BY year ORDER BY year DESC"
  );

  return NextResponse.json({
    papers,
    years: yearsRows.map((y) => ({ year: y.year, count: Number(y.count) })),
    totalCount: papers.length,
    repoPdfBranchUrl:
      "https://github.com/coderKuldeep09/jee-mains-prep-pro/tree/pyq-pdfs/02-PYQ-Papers-2002-2025",
    gistUrl:
      "https://github.com/coderKuldeep09/jee-mains-prep-pro/blob/main/data-archive/jee-main-pyq-papers-2002-2025.md",
    notes: {
      physics:
        "https://github.com/coderKuldeep09/jee-mains-prep-pro/blob/main/data-archive/free-jee-main-physics-notes.md",
      chemistry:
        "https://github.com/coderKuldeep09/jee-mains-prep-pro/blob/main/data-archive/free-jee-main-chemistry-notes.md",
      maths:
        "https://github.com/coderKuldeep09/jee-mains-prep-pro/blob/main/data-archive/free-jee-main-maths-notes.md",
    },
  });
}
