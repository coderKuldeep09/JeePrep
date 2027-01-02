import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { backfillStudentUids, normalizeStudentUidInput } from "@/lib/student-id";

export async function GET(req: Request) {
  await ensureSeeded();
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const url = new URL(req.url);
  const rawUid = url.searchParams.get("uid") || "";
  const normalizedUid = normalizeStudentUidInput(rawUid);

  if (!normalizedUid || normalizedUid.length < 4) {
    return NextResponse.json(
      { error: "Please enter a valid Student Unique ID (e.g. JP-100001)" },
      { status: 400 }
    );
  }

  const db = await getDb();
  let target = await db.queryOne<{
    id: number;
    student_uid: string | null;
    name: string;
    role: string;
    is_active: number | boolean;
    share_reports: number | boolean | null;
    target_exam: string;
    avatar_url: string | null;
    created_at: string;
  }>(
    `SELECT id, student_uid, name, role, is_active, share_reports, target_exam, avatar_url, created_at
     FROM users
     WHERE UPPER(COALESCE(student_uid, '')) = ?
     LIMIT 1`,
    [normalizedUid]
  );

  if (!target) {
    await backfillStudentUids(db);
    target = await db.queryOne<{
      id: number;
      student_uid: string | null;
      name: string;
      role: string;
      is_active: number | boolean;
      share_reports: number | boolean | null;
      target_exam: string;
      avatar_url: string | null;
      created_at: string;
    }>(
      `SELECT id, student_uid, name, role, is_active, share_reports, target_exam, avatar_url, created_at
       FROM users
       WHERE UPPER(COALESCE(student_uid, '')) = ?
       LIMIT 1`,
      [normalizedUid]
    );
  }

  if (!target || !Boolean(Number(target.is_active ?? 1))) {
    return NextResponse.json(
      { error: `No active student found with ID "${normalizedUid}".` },
      { status: 404 }
    );
  }

  const sharingAllowed =
    target.share_reports === undefined || target.share_reports === null
      ? true
      : Boolean(Number(target.share_reports));

  if (!sharingAllowed && target.id !== viewer.id && viewer.role !== "admin") {
    return NextResponse.json(
      { error: `Student ${normalizedUid} has disabled peer report sharing in their Profile.` },
      { status: 403 }
    );
  }

  const [sessions, attempts] = await Promise.all([
    db.queryAll<{
      id: number;
      mode: string;
      title: string;
      subjects_json: string;
      total_questions: number;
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
    }>(
      `SELECT id, mode, title, subjects_json, total_questions, time_taken_sec, status,
              score, max_score, correct_count, wrong_count, unattempted_count, accuracy,
              started_at, completed_at
       FROM test_sessions
       WHERE user_id = ? AND COALESCE(user_deleted, 0) = 0
       ORDER BY id DESC
       LIMIT 30`,
      [target.id]
    ),
    db.queryAll<{
      session_id: number;
      user_answer: string | null;
      is_correct: number | null;
      marks_awarded: number;
      time_spent_sec: number;
      subject: string;
    }>(
      `SELECT sa.session_id, sa.user_answer, sa.is_correct, sa.marks_awarded, sa.time_spent_sec, q.subject
       FROM session_attempts sa
       JOIN test_sessions ts ON ts.id = sa.session_id
       JOIN questions q ON q.id = sa.question_id
       WHERE ts.user_id = ? AND ts.status = 'COMPLETED' AND COALESCE(ts.user_deleted, 0) = 0`,
      [target.id]
    ),
  ]);

  const completedSessions = sessions.filter((s) => s.status === "COMPLETED");
  const sessionsWithAttempts = new Set(attempts.map((a) => Number(a.session_id)));

  let totalSolved = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalTimeSec = 0;

  const bySubject: Record<
    string,
    { subject: string; attempted: number; correct: number; wrong: number; marks: number; timeSec: number }
  > = {
    Physics: { subject: "Physics", attempted: 0, correct: 0, wrong: 0, marks: 0, timeSec: 0 },
    Chemistry: { subject: "Chemistry", attempted: 0, correct: 0, wrong: 0, marks: 0, timeSec: 0 },
    Mathematics: { subject: "Mathematics", attempted: 0, correct: 0, wrong: 0, marks: 0, timeSec: 0 },
  };

  for (const a of attempts) {
    const isAttempted = a.user_answer !== null && a.user_answer.trim() !== "";
    totalTimeSec += Number(a.time_spent_sec ?? 0);
    const subj = bySubject[a.subject];
    if (subj) {
      subj.timeSec += Number(a.time_spent_sec ?? 0);
      subj.marks += Number(a.marks_awarded ?? 0);
      if (isAttempted) {
        subj.attempted++;
        if (a.is_correct === 1) subj.correct++;
        else subj.wrong++;
      }
    }
    if (isAttempted) {
      totalSolved++;
      if (a.is_correct === 1) totalCorrect++;
      else totalWrong++;
    }
  }

  for (const s of completedSessions) {
    if (!sessionsWithAttempts.has(Number(s.id))) {
      const c = Number(s.correct_count ?? 0);
      const w = Number(s.wrong_count ?? 0);
      totalCorrect += c;
      totalWrong += w;
      totalSolved += c + w;
      totalTimeSec += Number(s.time_taken_sec ?? 0);
    }
  }

  const overallAccuracy =
    totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 1000) / 10 : 0;

  let avgScorePercent = 0;
  if (completedSessions.length > 0) {
    const sumPct = completedSessions.reduce((acc, s) => {
      const max = Number(s.max_score ?? 0);
      return acc + (max > 0 ? (Number(s.score ?? 0) / max) * 100 : 0);
    }, 0);
    avgScorePercent = Math.round((sumPct / completedSessions.length) * 10) / 10;
  }

  return NextResponse.json({
    student: {
      student_uid: target.student_uid || normalizedUid,
      name: target.name,
      target_exam: target.target_exam,
      avatar_url: target.avatar_url ?? null,
      role: target.role === "admin" ? "admin" : "student",
      memberSince: target.created_at,
      isSelf: target.id === viewer.id,
    },
    overview: {
      totalSessions: sessions.length,
      completedSessions: completedSessions.length,
      totalSolved,
      totalCorrect,
      totalWrong,
      overallAccuracy,
      avgScorePercent,
      totalTimeSec,
    },
    bySubject: Object.values(bySubject).map((s) => ({
      ...s,
      accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 1000) / 10 : 0,
    })),
    recentReports: sessions.map((s) => {
      let subjects: string[] = [];
      try {
        subjects = JSON.parse(s.subjects_json || "[]");
      } catch {
        subjects = [];
      }
      return {
        id: s.id,
        mode: s.mode,
        title: s.title,
        subjects,
        total_questions: s.total_questions,
        time_taken_sec: s.time_taken_sec,
        status: s.status,
        score: s.score,
        max_score: s.max_score,
        correct_count: s.correct_count,
        wrong_count: s.wrong_count,
        unattempted_count: s.unattempted_count,
        accuracy: s.accuracy,
        started_at: s.started_at,
        completed_at: s.completed_at,
      };
    }),
  });
}
