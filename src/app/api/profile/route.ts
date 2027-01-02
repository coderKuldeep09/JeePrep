import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword, verifyPassword } from "@/db/seed";
import { getCurrentUser, mapUserRow } from "@/lib/auth";
import { ensureUserStudentUid } from "@/lib/student-id";

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

function isValidAvatarUrl(value: string): boolean {
  if (value.length === 0) return true;
  if (SAFE_DATA_IMAGE_RE.test(value)) {
    return value.length <= 350_000;
  }
  if (value.length <= 500) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  }
  return false;
}

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
  target_exam: z.string().trim().min(2).max(50).optional(),
  share_reports: z.boolean().optional(),
  avatar_url: z
    .string()
    .trim()
    .max(350_000, "Profile photo must be under 250 KB after compression")
    .refine(isValidAvatarUrl, "Unsupported profile image format")
    .nullable()
    .optional(),
  current_password: z.string().optional(),
  new_password: z.string().min(6, "New password must be at least 6 characters").max(100).optional(),
});

export async function GET() {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const db = await getDb();
  const studentUid = await ensureUserStudentUid(db, user.id);

  const [statsRow, bookmarkRow, loginRows] = await Promise.all([
    db.queryOne<{
      total_sessions: number | string;
      completed_sessions: number | string;
      total_correct: number | string;
      total_wrong: number | string;
      total_time: number | string;
    }>(
      `SELECT
        COUNT(*) as total_sessions,
        SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_sessions,
        COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN correct_count ELSE 0 END), 0) as total_correct,
        COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN wrong_count ELSE 0 END), 0) as total_wrong,
        COALESCE(SUM(time_taken_sec), 0) as total_time
       FROM test_sessions
       WHERE user_id = ? AND COALESCE(user_deleted, 0) = 0`,
      [user.id]
    ),
    db.queryOne<{ c: number | string }>(
      "SELECT COUNT(*) as c FROM bookmarks WHERE user_id = ?",
      [user.id]
    ),
    db.queryAll<{
      id: number;
      method: string;
      logged_in_at: string;
    }>(
      `SELECT id, method, logged_in_at
       FROM user_logins
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 8`,
      [user.id]
    ),
  ]);

  const totalCorrect = Number(statsRow?.total_correct ?? 0);
  const totalWrong = Number(statsRow?.total_wrong ?? 0);
  const totalAttempted = totalCorrect + totalWrong;
  const overallAccuracy =
    totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  return NextResponse.json({
    user: { ...user, student_uid: studentUid },
    stats: {
      totalSessions: Number(statsRow?.total_sessions ?? 0),
      completedSessions: Number(statsRow?.completed_sessions ?? 0),
      totalAttempted,
      totalCorrect,
      totalWrong,
      overallAccuracy,
      totalTimeSec: Number(statsRow?.total_time ?? 0),
      bookmarksCount: Number(bookmarkRow?.c ?? 0),
    },
    recentLogins: loginRows,
  });
}

export async function PATCH(req: Request) {
  await ensureSeeded();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = UpdateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid profile update" },
        { status: 400 }
      );
    }

    const patch = parsed.data;
    const db = await getDb();

    const sets: string[] = [];
    const params: Array<string | number | null> = [];

    if (patch.name !== undefined) {
      sets.push("name = ?");
      params.push(patch.name);
    }
    if (patch.target_exam !== undefined) {
      sets.push("target_exam = ?");
      params.push(patch.target_exam);
    }
    if (patch.share_reports !== undefined) {
      sets.push("share_reports = ?");
      params.push(patch.share_reports ? 1 : 0);
    }
    if (patch.avatar_url !== undefined) {
      const cleanAvatar = patch.avatar_url && patch.avatar_url.length > 0 ? patch.avatar_url : null;
      sets.push("avatar_url = ?");
      params.push(cleanAvatar);
    }

    if (patch.new_password !== undefined) {
      const pwRow = await db.queryOne<{ password_hash: string }>(
        "SELECT password_hash FROM users WHERE id = ?",
        [user.id]
      );
      if (!pwRow || !patch.current_password || !verifyPassword(patch.current_password, pwRow.password_hash)) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 400 }
        );
      }
      sets.push("password_hash = ?");
      params.push(hashPassword(patch.new_password));
    }

    if (sets.length > 0) {
      await db.execute(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, [...params, user.id]);
    }

    const updatedRow = (await db.queryOne<{
      id: number;
      student_uid: string | null;
      name: string;
      email: string;
      role: string;
      is_active: number | boolean;
      share_reports: number | boolean;
      target_exam: string;
      avatar_url: string | null;
      created_at: string;
      last_login_at: string | null;
    }>(
      "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at FROM users WHERE id = ?",
      [user.id]
    ))!;

    return NextResponse.json({ user: mapUserRow(updatedRow) });
  } catch (err) {
    console.error("Profile PATCH error:", err);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
