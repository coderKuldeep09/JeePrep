import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";

const SubjectBreakdownEntrySchema = z.object({
  total: z.number().int().min(0).default(0),
  attempted: z.number().int().min(0).default(0),
  correct: z.number().int().min(0).default(0),
  wrong: z.number().int().min(0).default(0),
  marks: z.number().default(0),
});

const OmrSheetEntrySchema = z.object({
  qNum: z.number().int().min(1).max(150),
  subject: z.enum(["Physics", "Chemistry", "Mathematics"]),
  userAnswer: z.string().nullable().optional(),
  officialKey: z.string().nullable().optional(),
  status: z.enum(["correct", "wrong", "skipped"]),
  marks: z.number(),
});

const SubmitPaperOmrSchema = z.object({
  status: z.enum(["IN_PROGRESS", "COMPLETED"]).default("COMPLETED"),
  existingSessionId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2).max(160).optional(),
  subjects: z
    .array(z.enum(["Physics", "Chemistry", "Mathematics"]))
    .min(1)
    .default(["Physics", "Chemistry", "Mathematics"]),
  totalQuestions: z.number().int().min(1).max(150),
  timeLimitMinutes: z.number().min(0).max(360),
  timeTakenSec: z.number().int().min(0).max(86400),
  positiveMarks: z.number().min(0).max(20).default(4),
  negativeMarks: z.number().min(0).max(10).default(1),
  correctCount: z.number().int().min(0).max(150),
  wrongCount: z.number().int().min(0).max(150),
  unattemptedCount: z.number().int().min(0).max(150),
  score: z.number(),
  maxScore: z.number().min(0),
  subjectBreakdown: z
    .record(z.enum(["Physics", "Chemistry", "Mathematics"]), SubjectBreakdownEntrySchema)
    .optional(),
  omrSheet: z.array(OmrSheetEntrySchema).max(150).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const paperId = Number(id);
  if (!Number.isInteger(paperId) || paperId <= 0) {
    return NextResponse.json({ error: "Invalid paper ID" }, { status: 400 });
  }

  const db = await getDb();
  const paper = await db.queryOne<{ id: number; title: string; year: number; pdf_url: string }>(
    "SELECT id, title, year, pdf_url FROM pyq_papers WHERE id = ?",
    [paperId]
  );
  if (!paper) {
    return NextResponse.json({ error: "PYQ paper not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = SubmitPaperOmrSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid submission payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const attempted = d.correctCount + d.wrongCount;
    const accuracy =
      attempted > 0 ? Number(((d.correctCount / attempted) * 100).toFixed(1)) : 0;
    const now = new Date().toISOString();

    const chaptersMetadata = JSON.stringify({
      label: `PYQ ${paper.year}`,
      paperId: paper.id,
      pdfUrl: paper.pdf_url,
      subjectBreakdown: d.subjectBreakdown ?? null,
      omrSheet: d.omrSheet ?? null,
    });

    const title = d.title || `PDF OMR: ${paper.title}`;
    const subjectsJson = JSON.stringify(d.subjects);
    const difficultiesJson = JSON.stringify(["Easy", "Medium", "Hard"]);
    const questionTypesJson = JSON.stringify(["MCQ", "NUMERICAL"]);
    const timeLimitSec = Math.round(d.timeLimitMinutes * 60);
    const completedAt = d.status === "COMPLETED" ? now : null;

    let sessionId = d.existingSessionId ?? 0;
    let startedAt = now;

    if (sessionId > 0) {
      const existing = await db.queryOne<{ id: number; started_at: string }>(
        "SELECT id, started_at FROM test_sessions WHERE id = ? AND user_id = ?",
        [sessionId, user.id]
      );
      if (existing) {
        startedAt = existing.started_at;
        await db.execute(
          `UPDATE test_sessions
           SET title = ?, subjects_json = ?, chapters_json = ?, total_questions = ?,
               time_limit_sec = ?, time_taken_sec = ?, status = ?, score = ?, max_score = ?,
               correct_count = ?, wrong_count = ?, unattempted_count = ?, accuracy = ?,
               completed_at = ?
           WHERE id = ? AND user_id = ?`,
          [
            title,
            subjectsJson,
            chaptersMetadata,
            d.totalQuestions,
            timeLimitSec,
            d.timeTakenSec,
            d.status,
            d.score,
            d.maxScore,
            d.correctCount,
            d.wrongCount,
            d.unattemptedCount,
            accuracy,
            completedAt,
            sessionId,
            user.id,
          ]
        );
      } else {
        sessionId = 0;
      }
    }

    if (sessionId <= 0) {
      sessionId = await db.insertAndGetId(
        `INSERT INTO test_sessions (
          user_id, mode, title, subjects_json, difficulties_json, chapters_json,
          question_types_json, total_questions, time_limit_sec, time_taken_sec,
          positive_marks, negative_marks, status, score, max_score,
          correct_count, wrong_count, unattempted_count, accuracy, started_at, completed_at
        ) VALUES (?, 'MOCK', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.id,
          title,
          subjectsJson,
          difficultiesJson,
          chaptersMetadata,
          questionTypesJson,
          d.totalQuestions,
          timeLimitSec,
          d.timeTakenSec,
          d.positiveMarks,
          d.negativeMarks,
          d.status,
          d.score,
          d.maxScore,
          d.correctCount,
          d.wrongCount,
          d.unattemptedCount,
          accuracy,
          startedAt,
          completedAt,
        ]
      );
    }

    return NextResponse.json(
      {
        sessionId,
        status: d.status,
        accuracy,
        score: d.score,
        maxScore: d.maxScore,
        backupSession: {
          id: sessionId,
          mode: "MOCK",
          title,
          subjects_json: subjectsJson,
          difficulties_json: difficultiesJson,
          chapters_json: chaptersMetadata,
          question_types_json: questionTypesJson,
          total_questions: d.totalQuestions,
          time_limit_sec: timeLimitSec,
          time_taken_sec: d.timeTakenSec,
          positive_marks: d.positiveMarks,
          negative_marks: d.negativeMarks,
          status: d.status,
          score: d.score,
          max_score: d.maxScore,
          correct_count: d.correctCount,
          wrong_count: d.wrongCount,
          unattempted_count: d.unattemptedCount,
          accuracy,
          started_at: startedAt,
          completed_at: completedAt,
          attempts: [],
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Submit PDF OMR error:", err);
    return NextResponse.json({ error: "Failed to save OMR result" }, { status: 500 });
  }
}
