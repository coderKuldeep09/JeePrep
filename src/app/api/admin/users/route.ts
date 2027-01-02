import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword } from "@/db/seed";
import { mapUserRow, requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { generateUniqueStudentUid } from "@/lib/student-id";

const CreateUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(100),
  role: z.enum(["student", "admin"]).default("student"),
  target_exam: z.string().trim().min(2).max(50).default("JEE Main 2027"),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = await getDb();
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim();
  const role = url.searchParams.get("role");

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (role && role !== "ALL") {
    where.push("u.role = ?");
    params.push(role);
  }
  if (search) {
    where.push(
      "(LOWER(u.name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR LOWER(COALESCE(u.student_uid, '')) LIKE LOWER(?))"
    );
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const rows = await db.queryAll<{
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
    sessions_count: number | string;
    completed_count: number | string;
    deleted_sessions_count: number | string;
    avg_accuracy: number | string | null;
    bookmarks_count: number | string;
    login_count: number | string;
  }>(
    `SELECT u.id, u.student_uid, u.name, u.email, u.role, u.is_active, u.share_reports, u.target_exam, u.avatar_url, u.created_at, u.last_login_at,
            (SELECT COUNT(*) FROM test_sessions ts WHERE ts.user_id = u.id) as sessions_count,
            (SELECT COUNT(*) FROM test_sessions ts WHERE ts.user_id = u.id AND ts.status = 'COMPLETED') as completed_count,
            (SELECT COUNT(*) FROM test_sessions ts WHERE ts.user_id = u.id AND COALESCE(ts.user_deleted, 0) = 1) as deleted_sessions_count,
            (SELECT AVG(ts.accuracy) FROM test_sessions ts WHERE ts.user_id = u.id AND ts.status = 'COMPLETED') as avg_accuracy,
            (SELECT COUNT(*) FROM bookmarks b WHERE b.user_id = u.id) as bookmarks_count,
            (SELECT COUNT(*) FROM user_logins ul WHERE ul.user_id = u.id) as login_count
     FROM users u
     ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY COALESCE(u.last_login_at, u.created_at) DESC, u.id DESC`,
    params
  );

  const users = rows.map((r) => ({
    ...mapUserRow(r),
    sessionsCount: Number(r.sessions_count ?? 0),
    completedCount: Number(r.completed_count ?? 0),
    deletedSessionsCount: Number(r.deleted_sessions_count ?? 0),
    avgAccuracy: Math.round(Number(r.avg_accuracy ?? 0) * 10) / 10,
    bookmarksCount: Number(r.bookmarks_count ?? 0),
    loginCount: Number(r.login_count ?? 0),
  }));

  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = CreateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user payload" },
        { status: 400 }
      );
    }

    const u = parsed.data;
    const db = await getDb();
    const existing = await db.queryOne<{ id: number }>("SELECT id FROM users WHERE email = ?", [u.email]);
    if (existing) {
      return NextResponse.json({ error: "Email already exists" }, { status: 409 });
    }

    const now = new Date().toISOString();
    const studentUid = await generateUniqueStudentUid(db);
    const newId = await db.insertAndGetId(
      `INSERT INTO users (student_uid, name, email, password_hash, role, is_active, share_reports, target_exam, created_at)
       VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)`,
      [studentUid, u.name, u.email, hashPassword(u.password), u.role, u.target_exam, now]
    );

    const created = (await db.queryOne<{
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
      [newId]
    ))!;

    await recordAdminAudit(db, admin.id, "CREATE", "user", newId, `${u.email} (${u.role})`);

    return NextResponse.json(
      {
        user: {
          ...mapUserRow(created),
          sessionsCount: 0,
          completedCount: 0,
          avgAccuracy: 0,
          bookmarksCount: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Admin create user error:", err);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}
