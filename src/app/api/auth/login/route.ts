import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded, verifyPassword } from "@/db/seed";
import { recordUserLogin } from "@/lib/login-audit";
import { ensureUserStudentUid, normalizeStudentUidInput } from "@/lib/student-id";
import { issueStudentLoginOtp } from "@/lib/otp-email";
import {
  createSessionToken,
  mapUserRow,
  SESSION_COOKIE_NAME,
  setSessionCookieOptions,
} from "@/lib/auth";

const LoginSchema = z.object({
  email: z.string().trim().min(3, "Email or Student ID is required"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials" },
        { status: 400 }
      );
    }

    const rawIdentifier = parsed.data.email.trim();
    const lowerEmail = rawIdentifier.toLowerCase();
    const normalizedUid = normalizeStudentUidInput(rawIdentifier);
    const { password } = parsed.data;
    const db = await getDb();

    const row = await db.queryOne<{
      id: number;
      student_uid: string | null;
      name: string;
      email: string;
      password_hash: string;
      role: string;
      is_active: number | boolean;
      share_reports: number | boolean;
      target_exam: string;
      avatar_url: string | null;
      created_at: string;
      last_login_at: string | null;
    }>(
      `SELECT id, student_uid, name, email, password_hash, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at
       FROM users
       WHERE LOWER(email) = ? OR UPPER(COALESCE(student_uid, '')) = ?
       LIMIT 1`,
      [lowerEmail, normalizedUid]
    );

    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json({ error: "Invalid email/ID or password" }, { status: 401 });
    }

    if (!Boolean(Number(row.is_active ?? 1))) {
      return NextResponse.json(
        { error: "This account has been deactivated by an administrator." },
        { status: 403 }
      );
    }

    if (!row.student_uid || !row.student_uid.trim()) {
      row.student_uid = await ensureUserStudentUid(db, row.id);
    }

    // Require 6-digit OTP verification for student Email / Student ID + Password logins
    if (row.role !== "admin") {
      const otpChallenge = await issueStudentLoginOtp(db, {
        id: row.id,
        name: row.name,
        email: row.email,
      });
      return NextResponse.json({
        requiresOtp: true,
        ...otpChallenge,
      });
    }

    const now = new Date().toISOString();
    await db.execute("UPDATE users SET last_login_at = ? WHERE id = ?", [now, row.id]);
    await recordUserLogin(db, row.id, "password", req, now);

    const user = mapUserRow({ ...row, last_login_at: now });
    const token = await createSessionToken(user.id, user.email, user.role);
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, setSessionCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Login error:", err);
    const pgCode =
      err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : "";
    const detail =
      pgCode === "28P01"
        ? "Database authentication failed — check DATABASE_URL password in server env."
        : pgCode
        ? `Database error (${pgCode}) — check server DATABASE_URL configuration.`
        : "Login failed on server — check /api/health.";
    return NextResponse.json({ error: detail }, { status: 500 });
  }
}
