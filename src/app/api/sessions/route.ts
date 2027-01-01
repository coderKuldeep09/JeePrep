import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { mapQuestionRow, type RawQuestionRow } from "@/lib/evaluator";
import { generateDynamicQuestions } from "@/lib/question-generator";
import { normalizeQuestionText } from "@/lib/question-dedupe";
import type { Subject } from "@/types";

const CreateSessionSchema = z.object({
  mode: z.enum(["PRACTICE", "MOCK"]),
  title: z.string().trim().max(120).optional(),
  subjects: z
    .array(z.enum(["Physics", "Chemistry", "Mathematics"]))
    .min(1, "Select at least one subject"),
  difficulties: z
    .array(z.enum(["Easy", "Medium", "Hard"]))
    .min(1, "Select at least one difficulty"),
  chapters: z.array(z.string()).default([]),
  questionTypes: z.array(z.enum(["MCQ", "NUMERICAL"])).min(1, "Select at least one question type"),
  numQuestions: z.number().int().min(1).max(120),
  timeLimitMinutes: z.number().min(0).max(360),
  positiveMarks: z.number().min(0).max(20).default(4),
  negativeMarks: z.number().min(0).max(10).default(1),
  onlyBookmarked: z.boolean().optional(),
  onlyUnattempted: z.boolean().optional(),
  autoGenerateFresh: z.boolean().optional(),
  yearFilter: z.string().optional(),
});

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function GET(req: Request) {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const db = await getDb();
  const url = new URL(req.url);
  const mode = url.searchParams.get("mode");
  const status = url.searchParams.get("status");
  const subject = url.searchParams.get("subject");
  const difficulty = url.searchParams.get("difficulty");
  const search = url.searchParams.get("search")?.trim();
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const where: string[] = ["user_id = ?", "COALESCE(user_deleted, 0) = 0"];
  const params: Array<string | number> = [user.id];

  if (mode && mode !== "ALL") {
    where.push("mode = ?");
    params.push(mode);
  }
  if (status && status !== "ALL") {
    where.push("status = ?");
    params.push(status);
  }
  if (subject && subject !== "All") {
    where.push("subjects_json LIKE ?");
    params.push(`%"${subject}"%`);
  }
  if (difficulty && difficulty !== "All") {
    where.push("difficulties_json LIKE ?");
    params.push(`%"${difficulty}"%`);
  }
  if (search) {
    where.push("LOWER(title) LIKE LOWER(?)");
    params.push(`%${search}%`);
  }
  if (from) {
    where.push("started_at >= ?");
    params.push(`${from}T00:00:00.000Z`);
  }
  if (to) {
    where.push("started_at <= ?");
    params.push(`${to}T23:59:59.999Z`);
  }

  const rows = await db.queryAll<Record<string, unknown>>(
    `SELECT * FROM test_sessions WHERE ${where.join(" AND ")} ORDER BY id DESC`,
    params
  );

  const sessions = rows.map((r) => {
    const parsedChapters = JSON.parse(String(r.chapters_json));
    const paperId =
      parsedChapters && typeof parsedChapters === "object" && !Array.isArray(parsedChapters)
        ? Number(parsedChapters.paperId ?? 0) || null
        : null;
    return {
      id: r.id,
      user_id: r.user_id,
      mode: r.mode,
      title: r.title,
      subjects: JSON.parse(String(r.subjects_json)),
      difficulties: JSON.parse(String(r.difficulties_json)),
      chapters: Array.isArray(parsedChapters) ? parsedChapters : [],
      paperId,
      question_types: JSON.parse(String(r.question_types_json)),
      total_questions: r.total_questions,
      time_limit_sec: r.time_limit_sec,
      time_taken_sec: r.time_taken_sec,
      positive_marks: r.positive_marks,
      negative_marks: r.negative_marks,
      status: r.status,
      score: r.score,
      max_score: r.max_score,
      correct_count: r.correct_count,
      wrong_count: r.wrong_count,
      unattempted_count: r.unattempted_count,
      accuracy: r.accuracy,
      started_at: r.started_at,
      completed_at: r.completed_at,
    };
  });

  return NextResponse.json({ sessions });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = CreateSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid session config" },
        { status: 400 }
      );
    }

    const cfg = parsed.data;
    const db = await getDb();

    const placeholdersSubj = cfg.subjects.map(() => "?").join(",");
    const placeholdersDiff = cfg.difficulties.map(() => "?").join(",");
    const placeholdersType = cfg.questionTypes.map(() => "?").join(",");

    const where: string[] = [
      "(q.created_by IS NULL OR q.created_by = ?)",
      `q.subject IN (${placeholdersSubj})`,
      `q.difficulty IN (${placeholdersDiff})`,
      `q.type IN (${placeholdersType})`,
    ];
    const params: Array<string | number> = [
      user.id,
      ...cfg.subjects,
      ...cfg.difficulties,
      ...cfg.questionTypes,
    ];

    if (cfg.chapters.length > 0) {
      where.push(`q.chapter IN (${cfg.chapters.map(() => "?").join(",")})`);
      params.push(...cfg.chapters);
    }

    if (cfg.yearFilter && cfg.yearFilter !== "All") {
      if (cfg.yearFilter === "2025") {
        where.push("q.year = 2025");
      } else if (cfg.yearFilter === "PRE_2025") {
        where.push("(q.year IS NULL OR q.year < 2025)");
      } else if (Number.isInteger(Number(cfg.yearFilter))) {
        where.push("q.year = ?");
        params.push(Number(cfg.yearFilter));
      }
    }

    if (cfg.onlyBookmarked) {
      where.push("EXISTS (SELECT 1 FROM bookmarks b WHERE b.question_id = q.id AND b.user_id = ?)");
      params.push(user.id);
    }

    if (cfg.onlyUnattempted) {
      where.push(
        `NOT EXISTS (
          SELECT 1 FROM session_attempts sa
          JOIN test_sessions ts ON ts.id = sa.session_id
          WHERE sa.question_id = q.id AND ts.user_id = ? AND sa.user_answer IS NOT NULL
        )`
      );
      params.push(user.id);
    }

    // Fetch only up to limitPerSubj least-seen randomized candidates per subject via windowing
    // instead of scanning/transferring all 13,444 rows across the network.
    const limitPerSubj = Math.min(Math.max(cfg.numQuestions, 45), 120);
    type CandidateLite = {
      id: number;
      subject: Subject;
      is_rich: number;
      times_seen: number | string;
    };

    const runCandidateQuery = () =>
      db.queryAll<CandidateLite>(
        `WITH user_seen AS (
           SELECT sa.question_id, COUNT(*) AS times_seen
           FROM session_attempts sa
           JOIN test_sessions ts ON ts.id = sa.session_id
           WHERE ts.user_id = ?
           GROUP BY sa.question_id
         ),
         ranked AS (
           SELECT
             q.id,
             q.subject,
             COALESCE(us.times_seen, 0) AS times_seen,
             CASE
               WHEN q.solution_steps IS NOT NULL
                AND LENGTH(TRIM(q.solution_steps)) >= 35
                AND q.solution_steps NOT LIKE 'Official %Answer Key:%'
               THEN 1 ELSE 0
             END AS is_rich,
             ROW_NUMBER() OVER (
               PARTITION BY q.subject
               ORDER BY
                 COALESCE(us.times_seen, 0) ASC,
                 CASE
                   WHEN q.solution_steps IS NOT NULL
                    AND LENGTH(TRIM(q.solution_steps)) >= 35
                    AND q.solution_steps NOT LIKE 'Official %Answer Key:%'
                   THEN 1 ELSE 0
                 END DESC,
                 RANDOM()
             ) AS rn
           FROM questions q
           LEFT JOIN user_seen us ON us.question_id = q.id
           WHERE ${where.join(" AND ")}
         )
         SELECT id, subject, is_rich, times_seen
         FROM ranked
         WHERE rn <= ?`,
        [user.id, ...params, limitPerSubj]
      );

    let candidateRows = await runCandidateQuery();
    if (candidateRows.length === 0) {
      const anyQuestion = await db.queryOne<{ id: number }>("SELECT id FROM questions LIMIT 1");
      if (!anyQuestion) {
        await ensureSeeded();
        candidateRows = await runCandidateQuery();
      }
    }

    const seenCountMap = new Map<number, number>();
    for (const r of candidateRows) {
      seenCountMap.set(Number(r.id), Number(r.times_seen));
    }

    // Determine effective subjects that actually match selected chapters (if chapters filter is active)
    let activeSubjects: Subject[] = [...cfg.subjects];
    if (cfg.chapters.length > 0) {
      const { SYLLABUS_UNITS } = await import("@/lib/syllabus");
      const subjectsWithMatchingChapters = new Set<Subject>();
      for (const q of candidateRows) {
        subjectsWithMatchingChapters.add(q.subject);
      }
      for (const u of SYLLABUS_UNITS) {
        if (cfg.subjects.includes(u.subject) && u.chapters.some((c) => cfg.chapters.includes(c))) {
          subjectsWithMatchingChapters.add(u.subject);
        }
      }
      const filtered = cfg.subjects.filter((s) => subjectsWithMatchingChapters.has(s));
      if (filtered.length > 0) {
        activeSubjects = filtered;
      }
    }

    // Target per active subject (balanced distribution)
    const basePerSubj = Math.floor(cfg.numQuestions / activeSubjects.length);
    const remainder = cfg.numQuestions % activeSubjects.length;
    const targetPerSubj: Record<Subject, number> = {
      Physics: 0,
      Chemistry: 0,
      Mathematics: 0,
    };
    activeSubjects.forEach((s, idx) => {
      targetPerSubj[s] = basePerSubj + (idx < remainder ? 1 : 0);
    });

    // Determine how many UNSEEN questions exist per active subject, and auto-generate fresh ones if enabled
    const shouldAutoGenerate = cfg.autoGenerateFresh !== false && !cfg.onlyBookmarked;
    const neededGenBySubject: Partial<Record<Subject, number>> = {};

    if (shouldAutoGenerate) {
      for (const s of activeSubjects) {
        const unseenInSubj = candidateRows.filter(
          (q) => q.subject === s && (seenCountMap.get(q.id) ?? 0) === 0
        ).length;
        const deficit = targetPerSubj[s] - unseenInSubj;
        if (deficit > 0) {
          neededGenBySubject[s] = deficit;
        }
      }

      const totalDeficit = Object.values(neededGenBySubject).reduce((a, b) => a + (b ?? 0), 0);
      if (totalDeficit > 0) {
        const existingTextRows = await db.queryAll<{ question_text: string }>(
          `SELECT question_text FROM questions WHERE subject IN (${placeholdersSubj}) LIMIT 1500`,
          [...cfg.subjects]
        );
        const existingTexts = new Set(
          existingTextRows.map((r) => normalizeQuestionText(r.question_text))
        );
        const freshQuestions = generateDynamicQuestions({
          subjects: activeSubjects,
          difficulties: cfg.difficulties,
          questionTypes: cfg.questionTypes,
          chapters: cfg.chapters,
          existingTexts,
          neededCountBySubject: neededGenBySubject,
        });

        if (freshQuestions.length > 0) {
          const nowGen = new Date().toISOString();
          await db.transaction(async (tx) => {
            for (const fq of freshQuestions) {
              const newId = await tx.insertAndGetId(
                `INSERT INTO questions (
                  subject, chapter, topic, difficulty, type, year, shift,
                  question_text, options_json, correct_answer, solution_steps, formula_hint, source, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  fq.subject,
                  fq.chapter,
                  fq.topic,
                  fq.difficulty,
                  fq.type,
                  fq.year,
                  fq.shift,
                  fq.question_text,
                  fq.options ? JSON.stringify(fq.options) : null,
                  fq.correct_answer,
                  fq.solution_steps,
                  fq.formula_hint,
                  fq.source ?? "JEE Dynamic Variation",
                  nowGen,
                ]
              );
              candidateRows.push({
                id: newId,
                subject: fq.subject,
                is_rich: 1,
                times_seen: 0,
              });
            }
          });
        }
      }
    }

    if (candidateRows.length === 0) {
      return NextResponse.json(
        { error: "No questions match your selected filters. Try broadening your selection." },
        { status: 400 }
      );
    }

    // Sort each subject pool by times_seen ASC, preferring questions with full step-by-step solutions first
    function sortByLeastSeen(pool: CandidateLite[]): CandidateLite[] {
      const shuffled = shuffleArray(pool);
      return shuffled.sort((a, b) => {
        const seenDiff = (seenCountMap.get(a.id) ?? 0) - (seenCountMap.get(b.id) ?? 0);
        if (seenDiff !== 0) return seenDiff;
        return Number(b.is_rich) - Number(a.is_rich);
      });
    }

    const targetCount = Math.min(cfg.numQuestions, candidateRows.length);
    const selected: CandidateLite[] = [];
    const selectedIds = new Set<number>();

    for (const s of activeSubjects) {
      const pool = sortByLeastSeen(candidateRows.filter((q) => q.subject === s));
      for (const q of pool.slice(0, targetPerSubj[s])) {
        if (selected.length >= targetCount) break;
        selected.push(q);
        selectedIds.add(q.id);
      }
    }

    if (selected.length < targetCount) {
      const remainingPool = sortByLeastSeen(candidateRows.filter((q) => !selectedIds.has(q.id)));
      for (const q of remainingPool) {
        if (selected.length >= targetCount) break;
        selected.push(q);
        selectedIds.add(q.id);
      }
    }

    const subjectOrder: Record<string, number> = { Physics: 0, Chemistry: 1, Mathematics: 2 };
    // Always keep sections ordered cleanly as Physics -> Chemistry -> Mathematics
    // so Physics starts at Q1 followed contiguously by Chemistry and Mathematics
    // while keeping questions within each subject shuffled.
    const orderedQuestions = [...selected].sort(
      (a, b) => subjectOrder[a.subject] - subjectOrder[b.subject]
    );

    const actualSubjects = (["Physics", "Chemistry", "Mathematics"] as Subject[]).filter((s) =>
      orderedQuestions.some((q) => q.subject === s)
    );

    const defaultTitle =
      cfg.title && cfg.title.length > 0
        ? cfg.title
        : `${cfg.mode === "MOCK" ? "Mock Test" : "Practice"} · ${
            actualSubjects.length === 3 ? "PCM" : actualSubjects.join(", ")
          } (${orderedQuestions.length}Q)`;

    const timeLimitSec = Math.round(cfg.timeLimitMinutes * 60);
    const maxScore = orderedQuestions.length * cfg.positiveMarks;
    const now = new Date().toISOString();

    const selectedIdsList = orderedQuestions.map((q) => Number(q.id));
    const selectedIdPlaceholders = selectedIdsList.map(() => "?").join(",");

    const { sessionId, questionRows, bookmarkedRows } = await db.transaction(async (tx) => {
      const sid = await tx.insertAndGetId(
        `INSERT INTO test_sessions (
          user_id, mode, title, subjects_json, difficulties_json, chapters_json,
          question_types_json, total_questions, time_limit_sec, positive_marks,
          negative_marks, max_score, unattempted_count, started_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.id,
          cfg.mode,
          defaultTitle,
          JSON.stringify(actualSubjects),
          JSON.stringify(cfg.difficulties),
          JSON.stringify(cfg.chapters),
          JSON.stringify(cfg.questionTypes),
          orderedQuestions.length,
          timeLimitSec,
          cfg.positiveMarks,
          cfg.negativeMarks,
          maxScore,
          orderedQuestions.length,
          now,
        ]
      );

      if (orderedQuestions.length > 0) {
        const valueTuples: string[] = [];
        const batchParams: Array<number | string> = [];
        for (let idx = 0; idx < orderedQuestions.length; idx++) {
          valueTuples.push("(?, ?, ?, ?, ?)");
          batchParams.push(sid, orderedQuestions[idx].id, idx + 1, idx === 0 ? 1 : 0, now);
        }
        await tx.execute(
          `INSERT INTO session_attempts (session_id, question_id, question_order, is_visited, updated_at)
           VALUES ${valueTuples.join(", ")}`,
          batchParams
        );
      }

      const [qRows, bmRows] = await Promise.all([
        selectedIdsList.length > 0
          ? tx.queryAll<RawQuestionRow>(
              `SELECT * FROM questions WHERE id IN (${selectedIdPlaceholders})`,
              selectedIdsList
            )
          : Promise.resolve([] as RawQuestionRow[]),
        tx.queryAll<{ question_id: number }>(
          "SELECT question_id FROM bookmarks WHERE user_id = ?",
          [user.id]
        ),
      ]);

      return { sessionId: sid, questionRows: qRows, bookmarkedRows: bmRows };
    });

    const qRowById = new Map<number, RawQuestionRow>();
    for (const r of questionRows) qRowById.set(Number(r.id), r);
    const hideAnswers = cfg.mode === "MOCK";

    const preloadSession = {
      id: sessionId,
      user_id: user.id,
      mode: cfg.mode,
      title: defaultTitle,
      subjects: actualSubjects,
      difficulties: cfg.difficulties,
      chapters: cfg.chapters,
      question_types: cfg.questionTypes,
      total_questions: orderedQuestions.length,
      time_limit_sec: timeLimitSec,
      time_taken_sec: 0,
      positive_marks: cfg.positiveMarks,
      negative_marks: cfg.negativeMarks,
      status: "IN_PROGRESS",
      score: 0,
      max_score: maxScore,
      correct_count: 0,
      wrong_count: 0,
      unattempted_count: orderedQuestions.length,
      accuracy: 0,
      started_at: now,
      completed_at: null,
    };

    const preloadAttempts = orderedQuestions
      .map((oq, idx) => {
        const qRow = qRowById.get(Number(oq.id));
        if (!qRow) return null;
        return {
          id: idx + 1,
          session_id: sessionId,
          question_id: Number(oq.id),
          question_order: idx + 1,
          user_answer: null,
          is_correct: null,
          is_marked_review: false,
          is_visited: idx === 0,
          marks_awarded: 0,
          time_spent_sec: 0,
          question: mapQuestionRow(qRow, hideAnswers),
        };
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);

    return NextResponse.json(
      {
        sessionId,
        preload: {
          session: preloadSession,
          attempts: preloadAttempts,
          bookmarkedIds: bookmarkedRows.map((b) => Number(b.question_id)),
          omrDetails: null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create session error:", err);
    return NextResponse.json({ error: "Failed to create session" }, { status: 500 });
  }
}
