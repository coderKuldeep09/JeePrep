import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";

export async function GET() {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = await getDb();

  const [
    userStats,
    questionStats,
    subjectRows,
    difficultyRows,
    typeRows,
    paperStats,
    noteStats,
    sessionStats,
    attemptStats,
    recentSessions,
    recentLogins,
    auditLogs,
  ] = await Promise.all([
    db.queryOne<{
      total: number | string;
      active: number | string;
      admins: number | string;
    }>(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active,
              SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as admins
       FROM users`
    ),
    db.queryOne<{ total: number | string }>("SELECT COUNT(*) as total FROM questions"),
    db.queryAll<{ subject: string; count: number | string }>(
      "SELECT subject, COUNT(*) as count FROM questions GROUP BY subject"
    ),
    db.queryAll<{ difficulty: string; count: number | string }>(
      "SELECT difficulty, COUNT(*) as count FROM questions GROUP BY difficulty"
    ),
    db.queryAll<{ type: string; count: number | string }>(
      "SELECT type, COUNT(*) as count FROM questions GROUP BY type"
    ),
    db.queryOne<{ total: number | string }>("SELECT COUNT(*) as total FROM pyq_papers"),
    db.queryOne<{ total: number | string }>("SELECT COUNT(*) as total FROM study_notes"),
    db.queryOne<{
      total: number | string;
      completed: number | string;
      deleted_by_student: number | string;
      avg_accuracy: number | string | null;
    }>(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed,
              SUM(CASE WHEN COALESCE(user_deleted, 0) = 1 THEN 1 ELSE 0 END) as deleted_by_student,
              AVG(CASE WHEN status = 'COMPLETED' THEN accuracy ELSE NULL END) as avg_accuracy
       FROM test_sessions`
    ),
    db.queryOne<{ total: number | string }>("SELECT COUNT(*) as total FROM session_attempts"),
    db.queryAll<{
      id: number;
      mode: string;
      title: string;
      total_questions: number;
      score: number;
      max_score: number;
      correct_count: number;
      wrong_count: number;
      unattempted_count: number;
      accuracy: number;
      time_taken_sec: number;
      status: string;
      started_at: string;
      completed_at: string | null;
      user_deleted: number | null;
      user_deleted_at: string | null;
      user_id: number;
      user_name: string;
      user_email: string;
    }>(
      `SELECT ts.id, ts.mode, ts.title, ts.total_questions, ts.score, ts.max_score,
              ts.correct_count, ts.wrong_count, ts.unattempted_count, ts.accuracy, ts.time_taken_sec,
              ts.status, ts.started_at, ts.completed_at,
              COALESCE(ts.user_deleted, 0) as user_deleted, ts.user_deleted_at,
              ts.user_id, u.name as user_name, u.email as user_email
       FROM test_sessions ts
       JOIN users u ON u.id = ts.user_id
       ORDER BY COALESCE(ts.completed_at, ts.started_at) DESC, ts.id DESC
       LIMIT 25`
    ),
    db.queryAll<{
      id: number;
      user_id: number;
      user_name: string;
      user_email: string;
      target_exam: string;
      method: string;
      logged_in_at: string;
    }>(
      `SELECT ul.id, ul.user_id, u.name as user_name, u.email as user_email,
              u.target_exam, ul.method, ul.logged_in_at
       FROM user_logins ul
       JOIN users u ON u.id = ul.user_id
       ORDER BY ul.id DESC
       LIMIT 15`
    ),
    db.queryAll<{
      id: number;
      admin_id: number | null;
      admin_email: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      details: string | null;
      created_at: string;
    }>(
      `SELECT a.id, a.admin_id, u.email as admin_email, a.action, a.entity_type, a.entity_id,
              a.details, a.created_at
       FROM admin_audit_logs a
       LEFT JOIN users u ON u.id = a.admin_id
       ORDER BY a.id DESC
       LIMIT 30`
    ),
  ]);

  const bySubject: Record<string, number> = { Physics: 0, Chemistry: 0, Mathematics: 0 };
  for (const r of subjectRows) bySubject[r.subject] = Number(r.count);

  const byDifficulty: Record<string, number> = { Easy: 0, Medium: 0, Hard: 0 };
  for (const r of difficultyRows) byDifficulty[r.difficulty] = Number(r.count);

  const byType: Record<string, number> = { MCQ: 0, NUMERICAL: 0 };
  for (const r of typeRows) byType[r.type] = Number(r.count);

  return NextResponse.json({
    counts: {
      totalUsers: Number(userStats?.total ?? 0),
      activeUsers: Number(userStats?.active ?? 0),
      adminUsers: Number(userStats?.admins ?? 0),
      totalQuestions: Number(questionStats?.total ?? 0),
      totalPapers: Number(paperStats?.total ?? 0),
      totalNotes: Number(noteStats?.total ?? 0),
      totalSessions: Number(sessionStats?.total ?? 0),
      completedSessions: Number(sessionStats?.completed ?? 0),
      deletedByStudentCount: Number(sessionStats?.deleted_by_student ?? 0),
      avgAccuracy: Math.round(Number(sessionStats?.avg_accuracy ?? 0) * 10) / 10,
      totalAttempts: Number(attemptStats?.total ?? 0),
      bySubject,
      byDifficulty,
      byType,
    },
    recentSessions: recentSessions.map((s) => ({
      ...s,
      user_deleted: Boolean(Number(s.user_deleted ?? 0)),
    })),
    recentLogins,
    auditLogs,
  });
}
