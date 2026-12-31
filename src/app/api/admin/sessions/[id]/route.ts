import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { mapQuestionRow, type RawQuestionRow } from "@/lib/evaluator";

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
  const sessionId = Number(id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
  }

  const db = await getDb();
  const sessionRow = await db.queryOne<Record<string, unknown>>(
    `SELECT ts.*, u.name as user_name, u.email as user_email, u.target_exam as user_target_exam
     FROM test_sessions ts
     JOIN users u ON u.id = ts.user_id
     WHERE ts.id = ?`,
    [sessionId]
  );

  if (!sessionRow) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const attemptRows = await db.queryAll<
    RawQuestionRow & {
      attempt_id: number;
      session_id: number;
      question_id: number;
      question_order: number;
      user_answer: string | null;
      is_correct: number | null;
      is_marked_review: number;
      is_visited: number;
      marks_awarded: number;
      time_spent_sec: number;
    }
  >(
    `SELECT
      sa.id as attempt_id,
      sa.session_id,
      sa.question_id,
      sa.question_order,
      sa.user_answer,
      sa.is_correct,
      sa.is_marked_review,
      sa.is_visited,
      sa.marks_awarded,
      sa.time_spent_sec,
      q.*
     FROM session_attempts sa
     JOIN questions q ON q.id = sa.question_id
     WHERE sa.session_id = ?
     ORDER BY sa.question_order ASC`,
    [sessionId]
  );

  const rawChapters = JSON.parse(String(sessionRow.chapters_json));
  const omrDetails =
    rawChapters && typeof rawChapters === "object" && !Array.isArray(rawChapters)
      ? rawChapters
      : null;

  const session = {
    id: Number(sessionRow.id),
    user_id: Number(sessionRow.user_id),
    mode: String(sessionRow.mode),
    title: String(sessionRow.title),
    subjects: JSON.parse(String(sessionRow.subjects_json)),
    difficulties: JSON.parse(String(sessionRow.difficulties_json)),
    chapters: Array.isArray(rawChapters) ? rawChapters : [],
    question_types: JSON.parse(String(sessionRow.question_types_json)),
    total_questions: Number(sessionRow.total_questions),
    time_limit_sec: Number(sessionRow.time_limit_sec),
    time_taken_sec: Number(sessionRow.time_taken_sec),
    positive_marks: Number(sessionRow.positive_marks),
    negative_marks: Number(sessionRow.negative_marks),
    status: String(sessionRow.status),
    score: Number(sessionRow.score),
    max_score: Number(sessionRow.max_score),
    correct_count: Number(sessionRow.correct_count),
    wrong_count: Number(sessionRow.wrong_count),
    unattempted_count: Number(sessionRow.unattempted_count),
    accuracy: Number(sessionRow.accuracy),
    started_at: String(sessionRow.started_at),
    completed_at: sessionRow.completed_at ? String(sessionRow.completed_at) : null,
    user_deleted: Boolean(Number(sessionRow.user_deleted ?? 0)),
    user_deleted_at: sessionRow.user_deleted_at ? String(sessionRow.user_deleted_at) : null,
  };

  const attempts = attemptRows.map((r) => ({
    id: r.attempt_id,
    session_id: r.session_id,
    question_id: r.question_id,
    question_order: r.question_order,
    user_answer: r.user_answer,
    is_correct: r.is_correct === null ? null : Boolean(r.is_correct),
    is_marked_review: Boolean(r.is_marked_review),
    is_visited: Boolean(r.is_visited),
    marks_awarded: Number(r.marks_awarded),
    time_spent_sec: Number(r.time_spent_sec),
    question: mapQuestionRow(r, false),
  }));

  return NextResponse.json({
    session,
    student: {
      id: Number(sessionRow.user_id),
      name: String(sessionRow.user_name),
      email: String(sessionRow.user_email),
      target_exam: String(sessionRow.user_target_exam),
    },
    attempts,
    omrDetails,
  });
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
  const sessionId = Number(id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.queryOne<{ id: number; title: string; user_id: number }>(
    "SELECT id, title, user_id FROM test_sessions WHERE id = ?",
    [sessionId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  await db.execute("DELETE FROM test_sessions WHERE id = ?", [sessionId]);
  await recordAdminAudit(
    db,
    admin.id,
    "DELETE",
    "test_session",
    sessionId,
    `${existing.title} (user_id=${existing.user_id})`
  );

  return NextResponse.json({ ok: true, id: sessionId });
}
