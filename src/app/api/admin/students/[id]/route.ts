import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { mapUserRow, requireAdminUser } from "@/lib/auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const studentId = Number(id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    return NextResponse.json({ error: "Invalid student ID" }, { status: 400 });
  }

  const db = await getDb();
  const userRow = await db.queryOne<{
    id: number;
    student_uid: string | null;
    name: string;
    email: string;
    role: string;
    is_active: number | boolean;
    share_reports: number | boolean;
    target_exam: string;
    avatar_url: string | null;
    created_at: string;
    last_login_at: string | null;
  }>(
    "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at FROM users WHERE id = ?",
    [studentId]
  );

  if (!userRow) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const [sessions, loginHistory, attemptAggs, bookmarkCountRow] = await Promise.all([
    db.queryAll<{
      id: number;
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
      subjects_json: string;
      chapters_json: string;
      user_deleted: number | null;
      user_deleted_at: string | null;
    }>(
      `SELECT id, mode, title, total_questions, time_limit_sec, time_taken_sec, status,
              score, max_score, correct_count, wrong_count, unattempted_count, accuracy,
              started_at, completed_at, subjects_json, chapters_json,
              COALESCE(user_deleted, 0) as user_deleted, user_deleted_at
       FROM test_sessions
       WHERE user_id = ?
       ORDER BY id DESC`,
      [studentId]
    ),
    db.queryAll<{
      id: number;
      method: string;
      ip_address: string | null;
      user_agent: string | null;
      logged_in_at: string;
    }>(
      `SELECT id, method, ip_address, user_agent, logged_in_at
       FROM user_logins
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 30`,
      [studentId]
    ),
    db.queryAll<{
      subject: string;
      total: number | string;
      attempted: number | string;
      correct: number | string;
      wrong: number | string;
      time_spent: number | string;
    }>(
      `SELECT q.subject,
              COUNT(*) as total,
              SUM(CASE WHEN sa.user_answer IS NOT NULL AND TRIM(sa.user_answer) != '' THEN 1 ELSE 0 END) as attempted,
              SUM(CASE WHEN sa.is_correct = 1 THEN 1 ELSE 0 END) as correct,
              SUM(CASE WHEN sa.is_correct = 0 THEN 1 ELSE 0 END) as wrong,
              COALESCE(SUM(sa.time_spent_sec), 0) as time_spent
       FROM session_attempts sa
       JOIN test_sessions ts ON ts.id = sa.session_id
       JOIN questions q ON q.id = sa.question_id
       WHERE ts.user_id = ? AND ts.status = 'COMPLETED'
       GROUP BY q.subject`,
      [studentId]
    ),
    db.queryOne<{ total: number | string }>(
      "SELECT COUNT(*) as total FROM bookmarks WHERE user_id = ?",
      [studentId]
    ),
  ]);

  let completedCount = 0;
  let deletedByStudentCount = 0;
  let totalScore = 0;
  let totalMaxScore = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnattempted = 0;
  let totalTimeSec = 0;

  const bySubject: Record<
    string,
    { subject: string; total: number; attempted: number; correct: number; wrong: number; accuracy: number; timeSec: number }
  > = {
    Physics: { subject: "Physics", total: 0, attempted: 0, correct: 0, wrong: 0, accuracy: 0, timeSec: 0 },
    Chemistry: { subject: "Chemistry", total: 0, attempted: 0, correct: 0, wrong: 0, accuracy: 0, timeSec: 0 },
    Mathematics: { subject: "Mathematics", total: 0, attempted: 0, correct: 0, wrong: 0, accuracy: 0, timeSec: 0 },
  };

  for (const row of attemptAggs) {
    if (!bySubject[row.subject]) continue;
    bySubject[row.subject] = {
      subject: row.subject,
      total: Number(row.total ?? 0),
      attempted: Number(row.attempted ?? 0),
      correct: Number(row.correct ?? 0),
      wrong: Number(row.wrong ?? 0),
      accuracy: 0,
      timeSec: Number(row.time_spent ?? 0),
    };
  }

  const sessionsWithAttempts = await db.queryAll<{ session_id: number }>(
    `SELECT DISTINCT sa.session_id
     FROM session_attempts sa
     JOIN test_sessions ts ON ts.id = sa.session_id
     WHERE ts.user_id = ?`,
    [studentId]
  );
  const hasAttemptRows = new Set(sessionsWithAttempts.map((x) => Number(x.session_id)));

  const mappedSessions = sessions.map((s) => {
    if (Number(s.user_deleted ?? 0) === 1) deletedByStudentCount++;
    if (s.status === "COMPLETED") {
      completedCount++;
      totalScore += Number(s.score ?? 0);
      totalMaxScore += Number(s.max_score ?? 0);
      totalCorrect += Number(s.correct_count ?? 0);
      totalWrong += Number(s.wrong_count ?? 0);
      totalUnattempted += Number(s.unattempted_count ?? 0);
      totalTimeSec += Number(s.time_taken_sec ?? 0);

      // Merge PDF OMR sessions (stored inside chapters_json) if no session_attempts rows exist
      if (!hasAttemptRows.has(Number(s.id))) {
        try {
          const parsed = JSON.parse(String(s.chapters_json || "[]"));
          if (parsed && !Array.isArray(parsed) && parsed.subjectBreakdown) {
            for (const [subj, b] of Object.entries(parsed.subjectBreakdown as Record<string, Record<string, number>>)) {
              if (!bySubject[subj]) continue;
              bySubject[subj].total += Number(b.total ?? 0);
              bySubject[subj].attempted += Number(b.attempted ?? 0);
              bySubject[subj].correct += Number(b.correct ?? 0);
              bySubject[subj].wrong += Number(b.wrong ?? 0);
            }
          }
        } catch {
          // ignore malformed chapters_json
        }
      }
    }

    let subjects: string[] = [];
    try {
      subjects = JSON.parse(String(s.subjects_json || "[]"));
    } catch {
      subjects = [];
    }

    return {
      id: Number(s.id),
      mode: s.mode,
      title: s.title,
      subjects,
      total_questions: Number(s.total_questions),
      time_limit_sec: Number(s.time_limit_sec),
      time_taken_sec: Number(s.time_taken_sec),
      status: s.status,
      score: Number(s.score),
      max_score: Number(s.max_score),
      correct_count: Number(s.correct_count),
      wrong_count: Number(s.wrong_count),
      unattempted_count: Number(s.unattempted_count),
      accuracy: Math.round(Number(s.accuracy ?? 0) * 10) / 10,
      started_at: s.started_at,
      completed_at: s.completed_at,
      user_deleted: Boolean(Number(s.user_deleted ?? 0)),
      user_deleted_at: s.user_deleted_at,
    };
  });

  for (const subj of Object.keys(bySubject)) {
    const b = bySubject[subj];
    const att = b.correct + b.wrong;
    b.accuracy = att > 0 ? Math.round((b.correct / att) * 1000) / 10 : 0;
  }

  const totalSolved = totalCorrect + totalWrong;
  const overallAccuracy =
    totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 1000) / 10 : 0;

  return NextResponse.json({
    student: mapUserRow(userRow),
    summary: {
      totalSessions: sessions.length,
      completedSessions: completedCount,
      inProgressSessions: sessions.length - completedCount,
      deletedByStudentCount,
      overallAccuracy,
      totalScore,
      totalMaxScore,
      totalCorrect,
      totalWrong,
      totalUnattempted,
      totalTimeSec,
      bookmarksCount: Number(bookmarkCountRow?.total ?? 0),
      loginCount: loginHistory.length,
    },
    subjectBreakdown: Object.values(bySubject),
    loginHistory,
    reports: mappedSessions,
  });
}
