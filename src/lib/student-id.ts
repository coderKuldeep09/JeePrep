import crypto from "node:crypto";
import type { DbClient } from "@/db";

export function normalizeStudentUidInput(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("JP-")) return cleaned;
  if (/^JP[0-9]{4,}$/.test(cleaned)) {
    return `JP-${cleaned.slice(2)}`;
  }
  if (/^[0-9]{4,}$/.test(cleaned)) {
    return `JP-${cleaned}`;
  }
  return cleaned;
}

export async function generateUniqueStudentUid(db: DbClient): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const codeNum =
      attempt < 10
        ? crypto.randomInt(100000, 1000000)
        : crypto.randomInt(1000000, 10000000);
    const candidate = `JP-${codeNum}`;
    const clash = await db.queryOne<{ id: number }>(
      "SELECT id FROM users WHERE student_uid = ?",
      [candidate]
    );
    if (!clash) {
      return candidate;
    }
  }
  return `JP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

export async function ensureUserStudentUid(db: DbClient, userId: number): Promise<string> {
  const existing = await db.queryOne<{ student_uid: string | null }>(
    "SELECT student_uid FROM users WHERE id = ?",
    [userId]
  );
  if (existing?.student_uid && existing.student_uid.trim()) {
    return existing.student_uid.trim();
  }
  const uid = await generateUniqueStudentUid(db);
  await db.execute(
    "UPDATE users SET student_uid = ? WHERE id = ? AND (student_uid IS NULL OR student_uid = '')",
    [uid, userId]
  );
  const refreshed = await db.queryOne<{ student_uid: string | null }>(
    "SELECT student_uid FROM users WHERE id = ?",
    [userId]
  );
  return refreshed?.student_uid?.trim() || uid;
}

export async function backfillStudentUids(db: DbClient): Promise<number> {
  const missing = await db.queryAll<{ id: number }>(
    "SELECT id FROM users WHERE student_uid IS NULL OR TRIM(student_uid) = '' ORDER BY id ASC"
  );
  let updated = 0;
  for (const row of missing) {
    const uid = await generateUniqueStudentUid(db);
    await db.execute(
      "UPDATE users SET student_uid = ? WHERE id = ? AND (student_uid IS NULL OR TRIM(student_uid) = '')",
      [uid, row.id]
    );
    updated++;
  }
  return updated;
}
