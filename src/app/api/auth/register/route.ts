import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword } from "@/db/seed";
import { recordUserLogin } from "@/lib/login-audit";
import { generateUniqueStudentUid } from "@/lib/student-id";
import {
  createSessionToken,
  mapUserRow,
  SESSION_COOKIE_NAME,
  setSessionCookieOptions,
} from "@/lib/auth";

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  target_exam: z.string().trim().min(2).max(50).optional(),
});

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, email, password, target_exam } = parsed.data;
    const db = await getDb();

    const existing = await db.queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const now = new Date().toISOString();
    const studentUid = await generateUniqueStudentUid(db);
    const userId = await db.insertAndGetId(
      "INSERT INTO users (student_uid, name, email, password_hash, role, is_active, share_reports, target_exam, created_at, last_login_at) VALUES (?, ?, ?, ?, 'student', 1, 1, ?, ?, ?)",
      [studentUid, name, email, passwordHash, target_exam ?? "JEE Main 2027", now, now]
    );

    const row = (await db.queryOne<{
      id: number;
      student_uid: string | null;
      name: string;
      email: string;
      role: string;
      is_active: number | boolean;
      share_reports: number | boolean;
      target_exam: string;
      created_at: string;
      last_login_at: string | null;
    }>(
      "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, created_at, last_login_at FROM users WHERE id = ?",
      [userId]
    ))!;

    await recordUserLogin(db, userId, "register", req, now);

    const user = mapUserRow(row);
    const token = await createSessionToken(user.id, user.email, user.role);
    const res = NextResponse.json({ user }, { status: 201 });
    res.cookies.set(SESSION_COOKIE_NAME, token, setSessionCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
