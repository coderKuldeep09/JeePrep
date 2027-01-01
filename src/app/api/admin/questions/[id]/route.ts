import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { mapQuestionRow, type RawQuestionRow } from "@/lib/evaluator";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidatePlatformStatsCache } from "@/lib/platform-stats";

const UpdateQuestionSchema = z.object({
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

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const qId = Number(id);
  if (!Number.isInteger(qId) || qId <= 0) {
    return NextResponse.json({ error: "Invalid question ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = UpdateQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload" },
        { status: 400 }
      );
    }

    const q = parsed.data;
    if (q.type === "MCQ" && (!q.options || q.options.length !== 4)) {
      return NextResponse.json(
        { error: "MCQ questions require 4 options" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const existing = await db.queryOne<{ id: number }>(
      "SELECT id FROM questions WHERE id = ?",
      [qId]
    );
    if (!existing) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }

    const now = new Date().toISOString();
    await db.execute(
      `UPDATE questions
       SET subject = ?, chapter = ?, topic = ?, difficulty = ?, type = ?,
           year = ?, shift = ?, question_text = ?, options_json = ?,
           correct_answer = ?, solution_steps = ?, formula_hint = ?,
           source = COALESCE(?, source), updated_at = ?
       WHERE id = ?`,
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
        q.source ?? null,
        now,
        qId,
      ]
    );

    const updated = (await db.queryOne<RawQuestionRow>(
      "SELECT * FROM questions WHERE id = ?",
      [qId]
    ))!;

    await recordAdminAudit(
      db,
      admin.id,
      "UPDATE",
      "question",
      qId,
      `Edited ${q.subject} · ${q.chapter}`
    );

    return NextResponse.json({ question: mapQuestionRow(updated, true) });
  } catch (err) {
    console.error("Admin update question error:", err);
    return NextResponse.json({ error: "Failed to update question" }, { status: 500 });
  }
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
  const qId = Number(id);
  if (!Number.isInteger(qId) || qId <= 0) {
    return NextResponse.json({ error: "Invalid question ID" }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.queryOne<{ id: number; subject: string; chapter: string }>(
    "SELECT id, subject, chapter FROM questions WHERE id = ?",
    [qId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Question not found" }, { status: 404 });
  }

  await db.execute("DELETE FROM questions WHERE id = ?", [qId]);
  invalidatePlatformStatsCache();
  await recordAdminAudit(
    db,
    admin.id,
    "DELETE",
    "question",
    qId,
    `Deleted ${existing.subject} · ${existing.chapter}`
  );

  return NextResponse.json({ ok: true, id: qId });
}
