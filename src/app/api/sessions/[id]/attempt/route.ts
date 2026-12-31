import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { checkAnswerCorrectness } from "@/lib/evaluator";
import type { QuestionType } from "@/types";

const PatchAttemptSchema = z.object({
  questionId: z.number().int().positive(),
  userAnswer: z.string().nullable().optional(),
  isMarkedReview: z.boolean().optional(),
  isVisited: z.boolean().optional(),
  nextQuestionId: z.number().int().positive().optional(),
  timeSpentSec: z.number().int().min(0).optional(),
  elapsedSessionSec: z.number().int().min(0).optional(),
  checkNow: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const sessionId = Number(id);
  const body = await req.json();
  const parsed = PatchAttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const data = parsed.data;
  const db = await getDb();

  // Single joined lookup (eliminates extra DB roundtrip on every question navigation)
  const row = await db.queryOne<{
    session_mode: string;
    session_status: string;
    positive_marks: number;
    negative_marks: number;
    attempt_id: number;
    user_answer: string | null;
    is_correct: number | null;
    is_marked_review: number;
    is_visited: number;
    marks_awarded: number;
    time_spent_sec: number;
    q_type: QuestionType;
    correct_answer: string;
    solution_steps: string;
    formula_hint: string | null;
  }>(
    `SELECT ts.mode as session_mode,
            ts.status as session_status,
            ts.positive_marks,
            ts.negative_marks,
            sa.id as attempt_id,
            sa.user_answer,
            sa.is_correct,
            sa.is_marked_review,
            sa.is_visited,
            sa.marks_awarded,
            sa.time_spent_sec,
            q.type as q_type,
            q.correct_answer,
            CASE WHEN ? = 1 THEN q.solution_steps ELSE '' END as solution_steps,
            CASE WHEN ? = 1 THEN q.formula_hint ELSE NULL END as formula_hint
     FROM test_sessions ts
     JOIN session_attempts sa ON sa.session_id = ts.id AND sa.question_id = ?
     JOIN questions q ON q.id = sa.question_id
     WHERE ts.id = ? AND ts.user_id = ?`,
    [data.checkNow ? 1 : 0, data.checkNow ? 1 : 0, data.questionId, sessionId, user.id]
  );

  if (!row) {
    return NextResponse.json({ error: "Session or attempt not found" }, { status: 404 });
  }
  if (row.session_status === "COMPLETED") {
    return NextResponse.json({ error: "Session already completed" }, { status: 400 });
  }

  const nextAnswer = data.userAnswer !== undefined ? data.userAnswer : row.user_answer;
  const nextMarked =
    data.isMarkedReview !== undefined ? (data.isMarkedReview ? 1 : 0) : row.is_marked_review;
  const nextVisited = data.isVisited !== undefined ? (data.isVisited ? 1 : 0) : row.is_visited;
  const nextTime = data.timeSpentSec !== undefined ? data.timeSpentSec : row.time_spent_sec;

  let nextIsCorrect: number | null = row.is_correct;
  let nextMarks = row.marks_awarded;

  if (
    row.session_mode === "PRACTICE" &&
    data.checkNow &&
    nextAnswer !== null &&
    nextAnswer.trim() !== ""
  ) {
    const ok = checkAnswerCorrectness(row.q_type, nextAnswer, row.correct_answer);
    nextIsCorrect = ok ? 1 : 0;
    nextMarks = ok ? row.positive_marks : -row.negative_marks;
  }

  const now = new Date().toISOString();
  const writeOps: Array<Promise<unknown>> = [
    db.execute(
      `UPDATE session_attempts
       SET user_answer = ?, is_correct = ?, is_marked_review = ?, is_visited = ?,
           marks_awarded = ?, time_spent_sec = ?, updated_at = ?
       WHERE id = ?`,
      [nextAnswer, nextIsCorrect, nextMarked, nextVisited, nextMarks, nextTime, now, row.attempt_id]
    ),
  ];

  if (data.elapsedSessionSec !== undefined) {
    writeOps.push(
      db.execute("UPDATE test_sessions SET time_taken_sec = ? WHERE id = ?", [
        data.elapsedSessionSec,
        sessionId,
      ])
    );
  }

  if (data.nextQuestionId && data.nextQuestionId !== data.questionId) {
    writeOps.push(
      db.execute(
        `UPDATE session_attempts SET is_visited = 1, updated_at = ?
         WHERE session_id = ? AND question_id = ? AND is_visited = 0`,
        [now, sessionId, data.nextQuestionId]
      )
    );
  }

  await Promise.all(writeOps);

  if (row.session_mode === "PRACTICE" && nextIsCorrect !== null && data.checkNow) {
    return NextResponse.json({
      saved: true,
      is_correct: Boolean(nextIsCorrect),
      marks_awarded: nextMarks,
      correct_answer: row.correct_answer,
      solution_steps: row.solution_steps,
      formula_hint: row.formula_hint,
    });
  }

  return NextResponse.json({ saved: true });
}
