import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";

export async function GET(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = await getDb();
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim();
  const mode = url.searchParams.get("mode") || "ALL";
  const status = url.searchParams.get("status") || "ALL";
  const deletedFilter = url.searchParams.get("deleted") || "ALL";
  const studentId = Number(url.searchParams.get("studentId") || "0");
  const page = Math.max(1, Number(url.searchParams.get("page") || "1"));
  const limit = Math.min(150, Math.max(10, Number(url.searchParams.get("limit") || "50")));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (mode !== "ALL") {
    where.push("ts.mode = ?");
    params.push(mode);
  }
  if (status !== "ALL") {
    where.push("ts.status = ?");
    params.push(status);
  }
  if (deletedFilter === "DELETED") {
    where.push("COALESCE(ts.user_deleted, 0) = 1");
  } else if (deletedFilter === "ACTIVE") {
    where.push("COALESCE(ts.user_deleted, 0) = 0");
  }
  if (studentId > 0) {
    where.push("ts.user_id = ?");
    params.push(studentId);
  }
  if (search) {
    where.push(
      "(LOWER(u.name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR LOWER(ts.title) LIKE LOWER(?))"
    );
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [countRow, summaryRow, rows, recentLogins] = await Promise.all([
    db.queryOne<{ total: number | string }>(
      `SELECT COUNT(*) as total
       FROM test_sessions ts
       JOIN users u ON u.id = ts.user_id
       ${whereClause}`,
      params
    ),
    db.queryOne<{
      total: number | string;
      completed: number | string;
      deleted_by_student: number | string;
    }>(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed,
              SUM(CASE WHEN COALESCE(user_deleted, 0) = 1 THEN 1 ELSE 0 END) as deleted_by_student
       FROM test_sessions`
    ),
    db.queryAll<{
      id: number;
      user_id: number;
      user_name: string;
      user_email: string;
      user_target_exam: string;
      mode: string;
      title: string;
      total_questions: number;
      time_limit_sec: number;
      time_taken_sec: number;
      status: string;
      score: number;
      max_score: number;
      correct_count: number;
      wrong_count: number;
      unattempted_count: number;
      accuracy: number;
      started_at: string;
      completed_at: string | null;
      user_deleted: number | null;
      user_deleted_at: string | null;
    }>(
      `SELECT ts.id, ts.user_id, u.name as user_name, u.email as user_email, u.target_exam as user_target_exam,
              ts.mode, ts.title, ts.total_questions, ts.time_limit_sec, ts.time_taken_sec,
              ts.status, ts.score, ts.max_score, ts.correct_count, ts.wrong_count, ts.unattempted_count,
              ts.accuracy, ts.started_at, ts.completed_at,
              COALESCE(ts.user_deleted, 0) as user_deleted, ts.user_deleted_at
       FROM test_sessions ts
       JOIN users u ON u.id = ts.user_id
       ${whereClause}
       ORDER BY COALESCE(ts.completed_at, ts.started_at) DESC, ts.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
    db.queryAll<{
      id: number;
      user_id: number;
      user_name: string;
      user_email: string;
      method: string;
      logged_in_at: string;
    }>(
      `SELECT ul.id, ul.user_id, u.name as user_name, u.email as user_email, ul.method, ul.logged_in_at
       FROM user_logins ul
       JOIN users u ON u.id = ul.user_id
       ORDER BY ul.id DESC
       LIMIT 15`
    ),
  ]);

  return NextResponse.json({
    reports: rows.map((r) => ({
      ...r,
      id: Number(r.id),
      user_id: Number(r.user_id),
      total_questions: Number(r.total_questions),
      time_limit_sec: Number(r.time_limit_sec),
      time_taken_sec: Number(r.time_taken_sec),
      score: Number(r.score),
      max_score: Number(r.max_score),
      correct_count: Number(r.correct_count),
      wrong_count: Number(r.wrong_count),
      unattempted_count: Number(r.unattempted_count),
      accuracy: Math.round(Number(r.accuracy ?? 0) * 10) / 10,
      user_deleted: Boolean(Number(r.user_deleted ?? 0)),
    })),
    total: Number(countRow?.total ?? 0),
    page,
    limit,
    summary: {
      totalReports: Number(summaryRow?.total ?? 0),
      completedReports: Number(summaryRow?.completed ?? 0),
      deletedByStudentCount: Number(summaryRow?.deleted_by_student ?? 0),
    },
    recentLogins,
  });
}
