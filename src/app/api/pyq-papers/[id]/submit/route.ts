import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { doesUserAnswerMatchKey, parsePaperPdf } from "@/lib/pyq-pdf-service";
import type { Subject } from "@/types";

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
  status: z.enum(["correct", "wrong", "attempted", "skipped"]),
  marks: z.number(),
  kind: z.enum(["MCQ", "NUMERICAL"]).optional(),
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
  const paper = await db.queryOne<{
    id: number;
    title: string;
    year: number;
    session_or_mode: string;
    pdf_url: string;
    drive_file_id: string;
  }>(
    "SELECT id, title, year, session_or_mode, pdf_url, drive_file_id FROM pyq_papers WHERE id = ?",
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

    // Auto-grade any solved questions using the PDF's Official Answer Key when completing
    let finalOmrSheet = d.omrSheet ? d.omrSheet.map((row) => ({ ...row })) : null;
    let finalCorrect = d.correctCount;
    let finalWrong = d.wrongCount;
    let finalUnattempted = d.unattemptedCount;
    let finalScore = d.score;
    let finalSubjectBreakdown = d.subjectBreakdown;

    if (finalOmrSheet && finalOmrSheet.length > 0) {
      const needsAutoKeys =
        d.status === "COMPLETED" &&
        finalOmrSheet.some(
          (r) => r.userAnswer && r.userAnswer.trim() !== "" && !r.officialKey && (r.status === "attempted" || r.status === "skipped")
        );

      let pdfKeys: Record<number, string> = {};
      if (needsAutoKeys) {
        try {
          const parsedPdf = await parsePaperPdf(paper.drive_file_id, paper);
          pdfKeys = parsedPdf.answerKeys;
        } catch {
          pdfKeys = {};
        }
      }

      const recomputedBreakdown: Record<
        Subject,
        { total: number; attempted: number; correct: number; wrong: number; marks: number }
      > = {
        Physics: { total: 0, attempted: 0, correct: 0, wrong: 0, marks: 0 },
        Chemistry: { total: 0, attempted: 0, correct: 0, wrong: 0, marks: 0 },
        Mathematics: { total: 0, attempted: 0, correct: 0, wrong: 0, marks: 0 },
      };

      let cCount = 0;
      let wCount = 0;
      let uCount = 0;

      finalOmrSheet = finalOmrSheet.map((row) => {
        const sb = recomputedBreakdown[row.subject];
        sb.total++;
        const ans = row.userAnswer?.trim() ?? "";
        if (!ans) {
          uCount++;
          return { ...row, userAnswer: null, status: "skipped" as const, marks: 0 };
        }

        const key = row.officialKey?.trim() || pdfKeys[row.qNum] || null;
        if (key) {
          const isRight = doesUserAnswerMatchKey(ans, key, row.kind ?? "MCQ");
          if (isRight) {
            cCount++;
            sb.attempted++;
            sb.correct++;
            sb.marks += d.positiveMarks;
            return { ...row, officialKey: key, status: "correct" as const, marks: d.positiveMarks };
          }
          wCount++;
          sb.attempted++;
          sb.wrong++;
          sb.marks -= d.negativeMarks;
          return { ...row, officialKey: key, status: "wrong" as const, marks: -d.negativeMarks };
        }

        // Fallback if manually graded without a key
        if (row.status === "correct") {
          cCount++;
          sb.attempted++;
          sb.correct++;
          sb.marks += d.positiveMarks;
          return { ...row, marks: d.positiveMarks };
        }
        if (row.status === "wrong") {
          wCount++;
          sb.attempted++;
          sb.wrong++;
          sb.marks -= d.negativeMarks;
          return { ...row, marks: -d.negativeMarks };
        }

        // Answered without any key -> keep as "attempted", NEVER mark as "skipped"
        sb.attempted++;
        return { ...row, status: "attempted" as const, marks: 0 };
      });

      finalCorrect = cCount;
      finalWrong = wCount;
      finalUnattempted = uCount;
      finalScore = cCount * d.positiveMarks - wCount * d.negativeMarks;
      finalSubjectBreakdown = recomputedBreakdown;
    }

    const attempted = finalCorrect + finalWrong;
    const accuracy =
      attempted > 0 ? Number(((finalCorrect / attempted) * 100).toFixed(1)) : 0;
    const now = new Date().toISOString();

    const chaptersMetadata = JSON.stringify({
      label: `PYQ ${paper.year}`,
      paperId: paper.id,
      pdfUrl: paper.pdf_url,
      answerKeyPdfUrl: `/api/pyq-papers/${paper.id}/pdf?part=answer-key`,
      subjectBreakdown: finalSubjectBreakdown ?? null,
      omrSheet: finalOmrSheet ?? null,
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
            finalScore,
            d.maxScore,
            finalCorrect,
            finalWrong,
            finalUnattempted,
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
          finalScore,
          d.maxScore,
          finalCorrect,
          finalWrong,
          finalUnattempted,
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
        score: finalScore,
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
          score: finalScore,
          max_score: d.maxScore,
          correct_count: finalCorrect,
          wrong_count: finalWrong,
          unattempted_count: finalUnattempted,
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
