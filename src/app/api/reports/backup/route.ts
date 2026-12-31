import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { mapQuestionRow, type RawQuestionRow } from "@/lib/evaluator";
import { normalizeQuestionText } from "@/lib/question-dedupe";

const BackupAttemptSchema = z
  .object({
    question_id: z.number().int().optional(),
    question_text: z.string().optional(),
    question_order: z.number().int().min(1),
    user_answer: z.string().nullable().optional(),
    is_correct: z.number().int().nullable().optional(),
    is_marked_review: z.number().int().default(0),
    is_visited: z.number().int().default(0),
    marks_awarded: z.number().default(0),
    time_spent_sec: z.number().int().default(0),
    updated_at: z.string().optional(),
  })
  .passthrough();

const BackupSessionSchema = z
  .object({
    id: z.number().int().optional(),
    mode: z.enum(["PRACTICE", "MOCK"]),
    title: z.string().min(1).max(200),
    subjects_json: z.string(),
    difficulties_json: z.string(),
    chapters_json: z.string(),
    question_types_json: z.string(),
    total_questions: z.number().int().min(1),
    time_limit_sec: z.number().int().min(0),
    time_taken_sec: z.number().int().min(0),
    positive_marks: z.number(),
    negative_marks: z.number(),
    status: z.enum(["IN_PROGRESS", "COMPLETED"]),
    score: z.number(),
    max_score: z.number(),
    correct_count: z.number().int().min(0),
    wrong_count: z.number().int().min(0),
    unattempted_count: z.number().int().min(0),
    accuracy: z.number(),
    started_at: z.string(),
    completed_at: z.string().nullable().optional(),
    attempts: z.array(BackupAttemptSchema).default([]),
  })
  .passthrough();

const RestoreBackupSchema = z.object({
  sessions: z.array(BackupSessionSchema).max(500).default([]),
  bookmarks: z
    .array(
      z.object({
        question_id: z.number().int().optional(),
        question_text: z.string().optional(),
        note: z.string().nullable().optional(),
      })
    )
    .max(2000)
    .default([]),
});

export async function GET() {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const db = await getDb();

  const sessionRows = await db.queryAll<{
    id: number;
    mode: string;
    title: string;
    subjects_json: string;
    difficulties_json: string;
    chapters_json: string;
    question_types_json: string;
    total_questions: number;
    time_limit_sec: number;
    time_taken_sec: number;
    positive_marks: number;
    negative_marks: number;
    status: string;
    score: number;
    max_score: number;
    correct_count: number;
    wrong_count: number;
    unattempted_count: number;
    accuracy: number;
    started_at: string;
    completed_at: string | null;
  }>("SELECT * FROM test_sessions WHERE user_id = ? AND COALESCE(user_deleted, 0) = 0 ORDER BY id ASC", [user.id]);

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
      updated_at: string;
    }
  >(
    `SELECT sa.id as attempt_id, sa.session_id, sa.question_id, sa.question_order,
            sa.user_answer, sa.is_correct, sa.is_marked_review, sa.is_visited,
            sa.marks_awarded, sa.time_spent_sec, sa.updated_at, q.*
     FROM session_attempts sa
     JOIN test_sessions ts ON ts.id = sa.session_id
     JOIN questions q ON q.id = sa.question_id
     WHERE ts.user_id = ? AND COALESCE(ts.user_deleted, 0) = 0
     ORDER BY sa.session_id ASC, sa.question_order ASC`,
    [user.id]
  );

  const attemptsBySession = new Map<number, typeof attemptRows>();
  for (const a of attemptRows) {
    const list = attemptsBySession.get(a.session_id) ?? [];
    list.push(a);
    attemptsBySession.set(a.session_id, list);
  }

  const sessions = sessionRows.map((s) => ({
    id: s.id,
    mode: s.mode,
    title: s.title,
    subjects_json: s.subjects_json,
    difficulties_json: s.difficulties_json,
    chapters_json: s.chapters_json,
    question_types_json: s.question_types_json,
    total_questions: Number(s.total_questions),
    time_limit_sec: Number(s.time_limit_sec),
    time_taken_sec: Number(s.time_taken_sec),
    positive_marks: Number(s.positive_marks),
    negative_marks: Number(s.negative_marks),
    status: s.status,
    score: Number(s.score),
    max_score: Number(s.max_score),
    correct_count: Number(s.correct_count),
    wrong_count: Number(s.wrong_count),
    unattempted_count: Number(s.unattempted_count),
    accuracy: Number(s.accuracy),
    started_at: s.started_at,
    completed_at: s.completed_at,
    attempts: (attemptsBySession.get(s.id) ?? []).map((a) => ({
      id: a.attempt_id,
      session_id: a.session_id,
      question_id: a.question_id,
      question_text: a.question_text,
      question_order: Number(a.question_order),
      user_answer: a.user_answer,
      is_correct: a.is_correct === null ? null : Number(a.is_correct),
      is_marked_review: Number(a.is_marked_review),
      is_visited: Number(a.is_visited),
      marks_awarded: Number(a.marks_awarded),
      time_spent_sec: Number(a.time_spent_sec),
      updated_at: a.updated_at,
      question: mapQuestionRow(a, false),
    })),
  }));

  const bookmarkRows = await db.queryAll<{
    question_id: number;
    question_text: string;
    note: string | null;
  }>(
    `SELECT b.question_id, q.question_text, b.note
     FROM bookmarks b
     JOIN questions q ON q.id = b.question_id
     WHERE b.user_id = ?`,
    [user.id]
  );

  return NextResponse.json({
    version: 1,
    profileName: user.name,
    exportedAt: new Date().toISOString(),
    sessions,
    bookmarks: bookmarkRows,
  });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const db = await getDb();

  try {
    const body = await req.json();
    const parsed = RestoreBackupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid backup payload" },
        { status: 400 }
      );
    }

    const existingSessions = await db.queryAll<{ title: string; started_at: string }>(
      "SELECT title, started_at FROM test_sessions WHERE user_id = ?",
      [user.id]
    );
    const existingKeys = new Set(existingSessions.map((s) => `${s.title}::${s.started_at}`));

    const questionRows = await db.queryAll<{ id: number; question_text: string }>(
      "SELECT id, question_text FROM questions"
    );
    const qIdSet = new Set(questionRows.map((q) => q.id));
    const qIdByText = new Map<string, number>();
    for (const q of questionRows) {
      const k = normalizeQuestionText(q.question_text);
      if (!qIdByText.has(k)) qIdByText.set(k, q.id);
    }

    let restoredSessions = 0;
    let skippedSessions = 0;
    let restoredBookmarks = 0;
    const now = new Date().toISOString();

    await db.transaction(async (tx) => {
      for (const s of parsed.data.sessions) {
        const key = `${s.title}::${s.started_at}`;
        if (existingKeys.has(key)) {
          skippedSessions++;
          continue;
        }
        existingKeys.add(key);

        const sid = await tx.insertAndGetId(
          `INSERT INTO test_sessions (
            user_id, mode, title, subjects_json, difficulties_json, chapters_json,
            question_types_json, total_questions, time_limit_sec, time_taken_sec,
            positive_marks, negative_marks, status, score, max_score,
            correct_count, wrong_count, unattempted_count, accuracy, started_at, completed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            user.id,
            s.mode,
            s.title,
            s.subjects_json,
            s.difficulties_json,
            s.chapters_json,
            s.question_types_json,
            s.total_questions,
            s.time_limit_sec,
            s.time_taken_sec,
            s.positive_marks,
            s.negative_marks,
            s.status,
            s.score,
            s.max_score,
            s.correct_count,
            s.wrong_count,
            s.unattempted_count,
            s.accuracy,
            s.started_at,
            s.completed_at ?? null,
          ]
        );

        const usedQIds = new Set<number>();
        for (const a of s.attempts) {
          let resolvedQId: number | undefined;
          if (a.question_text) {
            resolvedQId = qIdByText.get(normalizeQuestionText(a.question_text));
          }
          if (!resolvedQId && a.question_id && qIdSet.has(a.question_id)) {
            resolvedQId = a.question_id;
          }
          if (!resolvedQId || usedQIds.has(resolvedQId)) continue;
          usedQIds.add(resolvedQId);

          await tx.execute(
            `INSERT INTO session_attempts (
              session_id, question_id, question_order, user_answer, is_correct,
              is_marked_review, is_visited, marks_awarded, time_spent_sec, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sid,
              resolvedQId,
              a.question_order,
              a.user_answer ?? null,
              a.is_correct ?? null,
              a.is_marked_review,
              a.is_visited,
              a.marks_awarded,
              a.time_spent_sec,
              a.updated_at ?? now,
            ]
          );
        }
        restoredSessions++;
      }

      for (const b of parsed.data.bookmarks) {
        let resolvedQId: number | undefined;
        if (b.question_text) {
          resolvedQId = qIdByText.get(normalizeQuestionText(b.question_text));
        }
        if (!resolvedQId && b.question_id && qIdSet.has(b.question_id)) {
          resolvedQId = b.question_id;
        }
        if (!resolvedQId) continue;

        await tx.execute(
          `INSERT INTO bookmarks (user_id, question_id, note, created_at)
           VALUES (?, ?, ?, ?) ON CONFLICT (user_id, question_id) DO NOTHING`,
          [user.id, resolvedQId, b.note ?? null, now]
        );
        restoredBookmarks++;
      }
    });

    return NextResponse.json({
      restoredSessions,
      skippedSessions,
      restoredBookmarks,
    });
  } catch (err) {
    console.error("Restore backup error:", err);
    return NextResponse.json({ error: "Failed to restore backup" }, { status: 500 });
  }
}
