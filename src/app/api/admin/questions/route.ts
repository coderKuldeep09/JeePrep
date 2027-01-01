import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { mapQuestionRow, type RawQuestionRow } from "@/lib/evaluator";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidatePlatformStatsCache } from "@/lib/platform-stats";

const QuestionPayloadSchema = z.object({
  subject: z.enum(["Physics", "Chemistry", "Mathematics"]),
  chapter: z.string().trim().min(2).max(120),
  topic: z.string().trim().min(2).max(120),
  difficulty: z.enum(["Easy", "Medium", "Hard"]),
  type: z.enum(["MCQ", "NUMERICAL"]),
  year: z.number().int().min(2002).max(2026).nullable().optional(),
  shift: z.string().trim().max(80).nullable().optional(),
  question_text: z.string().trim().min(3),
  options: z.array(z.string().trim().min(1)).length(4).nullable().optional(),
  correct_answer: z.string().trim().min(1),
  solution_steps: z.string().trim().min(1),
  formula_hint: z.string().trim().nullable().optional(),
  source: z.string().trim().max(120).optional(),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = await getDb();
  const url = new URL(req.url);
  const subject = url.searchParams.get("subject");
  const difficulty = url.searchParams.get("difficulty");
  const type = url.searchParams.get("type");
  const year = url.searchParams.get("year");
  const search = url.searchParams.get("search")?.trim();
  const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
  const limit = Math.min(50, Math.max(10, Number(url.searchParams.get("limit") || "25") || 25));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (subject && subject !== "All") {
    where.push("subject = ?");
    params.push(subject);
  }
  if (difficulty && difficulty !== "All") {
    where.push("difficulty = ?");
    params.push(difficulty);
  }
  if (type && type !== "All") {
    where.push("type = ?");
    params.push(type);
  }
  if (year && year !== "All" && Number.isInteger(Number(year))) {
    where.push("year = ?");
    params.push(Number(year));
  }
  if (search) {
    if (/^\d+$/.test(search)) {
      where.push("(id = ? OR LOWER(question_text) LIKE LOWER(?) OR LOWER(chapter) LIKE LOWER(?))");
      const like = `%${search}%`;
      params.push(Number(search), like, like);
    } else {
      where.push(
        "(LOWER(question_text) LIKE LOWER(?) OR LOWER(chapter) LIKE LOWER(?) OR LOWER(topic) LIKE LOWER(?))"
      );
      const like = `%${search}%`;
      params.push(like, like, like);
    }
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const countRow = await db.queryOne<{ c: number | string }>(
    `SELECT COUNT(*) as c FROM questions ${whereSql}`,
    params
  );
  const total = Number(countRow?.c ?? 0);

  const rows = await db.queryAll<RawQuestionRow>(
    `SELECT * FROM questions ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return NextResponse.json({
    questions: rows.map((r) => mapQuestionRow(r, true)),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = QuestionPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid question data" },
        { status: 400 }
      );
    }

    const q = parsed.data;
    if (q.type === "MCQ" && (!q.options || q.options.length !== 4)) {
      return NextResponse.json(
        { error: "MCQ questions require exactly 4 options" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const now = new Date().toISOString();
    const newId = await db.insertAndGetId(
      `INSERT INTO questions (
        subject, chapter, topic, difficulty, type, year, shift,
        question_text, options_json, correct_answer, solution_steps,
        formula_hint, source, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        q.subject,
        q.chapter,
        q.topic,
        q.difficulty,
        q.type,
        q.year ?? null,
        q.shift ?? null,
        q.question_text,
        q.type === "MCQ" && q.options ? JSON.stringify(q.options) : null,
        q.correct_answer,
        q.solution_steps,
        q.formula_hint ?? null,
        q.source || "Admin Added Question",
        admin.id,
        now,
        now,
      ]
    );

    const created = (await db.queryOne<RawQuestionRow>(
      "SELECT * FROM questions WHERE id = ?",
      [newId]
    ))!;

    await recordAdminAudit(
      db,
      admin.id,
      "CREATE",
      "question",
      newId,
      `${q.subject} · ${q.chapter} (${q.type})`
    );

    invalidatePlatformStatsCache();

    return NextResponse.json({ question: mapQuestionRow(created, true) }, { status: 201 });
  } catch (err) {
    console.error("Admin create question error:", err);
    return NextResponse.json({ error: "Failed to create question" }, { status: 500 });
  }
}
