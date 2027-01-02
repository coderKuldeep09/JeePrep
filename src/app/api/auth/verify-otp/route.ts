import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, type DbClient } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { recordUserLogin } from "@/lib/login-audit";
import { ensureUserStudentUid, generateUniqueStudentUid } from "@/lib/student-id";
import { verifyOtpHash } from "@/lib/otp-email";
import {
  createSessionToken,
  mapUserRow,
  resolveAuthSecret,
  SESSION_COOKIE_NAME,
  setSessionCookieOptions,
  verifyOtpChallengeToken,
} from "@/lib/auth";

const VerifyOtpSchema = z.object({
  challengeToken: z.string().min(10, "Verification session expired"),
  otp: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "Please enter the 6-digit verification code"),
});

async function validateAndConsumeOtpRow(params: {
  db: DbClient;
  table: "login_otps" | "signup_otps";
  otpId: number;
  otpInput: string;
}): Promise<
  | { ok: true; now: string }
  | { ok: false; status: number; error: string }
> {
  const { db, table, otpId, otpInput } = params;
  const otpRow = await db.queryOne<{
    id: number;
    otp_hash: string;
    attempts: number;
    expires_at: string;
    consumed_at: string | null;
  }>(`SELECT id, otp_hash, attempts, expires_at, consumed_at FROM ${table} WHERE id = ?`, [
    otpId,
  ]);

  if (!otpRow || otpRow.consumed_at) {
    return {
      ok: false,
      status: 401,
      error: "This OTP has already been used or replaced. Request a new code.",
    };
  }

  const now = new Date().toISOString();
  if (Date.now() > new Date(otpRow.expires_at).getTime()) {
    await db.execute(`UPDATE ${table} SET consumed_at = ? WHERE id = ?`, [now, otpRow.id]);
    return {
      ok: false,
      status: 401,
      error: "OTP has expired. Click Resend Code to get a new one.",
    };
  }

  const attempts = Number(otpRow.attempts ?? 0);
  if (attempts >= 5) {
    return {
      ok: false,
      status: 429,
      error: "Too many wrong attempts. Please resend a new verification code.",
    };
  }

  const secret = await resolveAuthSecret();
  if (!verifyOtpHash(otpInput, otpRow.otp_hash, secret)) {
    const nextAttempts = attempts + 1;
    if (nextAttempts >= 5) {
      await db.execute(`UPDATE ${table} SET attempts = ?, consumed_at = ? WHERE id = ?`, [
        nextAttempts,
        now,
        otpRow.id,
      ]);
      return {
        ok: false,
        status: 429,
        error: "Maximum wrong attempts reached. Please click Resend Code for a new OTP.",
      };
    }
    await db.execute(`UPDATE ${table} SET attempts = ? WHERE id = ?`, [nextAttempts, otpRow.id]);
    return {
      ok: false,
      status: 401,
      error: `Incorrect OTP. ${5 - nextAttempts} attempt(s) remaining.`,
    };
  }

  await db.execute(`UPDATE ${table} SET consumed_at = ? WHERE id = ?`, [now, otpRow.id]);
  return { ok: true, now };
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = VerifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid OTP format" },
        { status: 400 }
      );
    }

    const challenge = await verifyOtpChallengeToken(parsed.data.challengeToken);
    if (!challenge) {
      return NextResponse.json(
        { error: "OTP session expired. Please try again to get a fresh code." },
        { status: 401 }
      );
    }

    const db = await getDb();
    const purpose = challenge.purpose ?? "login";

    if (purpose === "register") {
      const pending = await db.queryOne<{
        id: number;
        name: string;
        email: string;
        password_hash: string;
        target_exam: string;
      }>(
        "SELECT id, name, email, password_hash, target_exam FROM signup_otps WHERE id = ? AND email = ?",
        [challenge.otpId, challenge.email]
      );
      if (!pending) {
        return NextResponse.json(
          { error: "Registration session not found. Please fill the form again." },
          { status: 404 }
        );
      }

      const check = await validateAndConsumeOtpRow({
        db,
        table: "signup_otps",
        otpId: pending.id,
        otpInput: parsed.data.otp,
      });
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status });
      }

      const duplicate = await db.queryOne<{ id: number }>(
        "SELECT id FROM users WHERE email = ?",
        [pending.email]
      );
      if (duplicate) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in." },
          { status: 409 }
        );
      }

      const studentUid = await generateUniqueStudentUid(db);
      const userId = await db.insertAndGetId(
        "INSERT INTO users (student_uid, name, email, password_hash, role, is_active, share_reports, target_exam, created_at, last_login_at) VALUES (?, ?, ?, ?, 'student', 1, 1, ?, ?, ?)",
        [
          studentUid,
          pending.name,
          pending.email,
          pending.password_hash,
          pending.target_exam || "JEE Main 2027",
          check.now,
          check.now,
        ]
      );

      const userRow = (await db.queryOne<{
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
        [userId]
      ))!;

      await recordUserLogin(db, userId, "register", req, check.now);

      const user = mapUserRow(userRow);
      const token = await createSessionToken(user.id, user.email, user.role);
      const res = NextResponse.json({ user, created: true }, { status: 201 });
      res.cookies.set(SESSION_COOKIE_NAME, token, setSessionCookieOptions(req));
      return res;
    }

    const loginOtpRow = await db.queryOne<{ id: number }>(
      "SELECT id FROM login_otps WHERE id = ? AND user_id = ?",
      [challenge.otpId, challenge.uid]
    );
    if (!loginOtpRow) {
      return NextResponse.json(
        { error: "Login OTP session not found. Please sign in again." },
        { status: 401 }
      );
    }

    const check = await validateAndConsumeOtpRow({
      db,
      table: "login_otps",
      otpId: loginOtpRow.id,
      otpInput: parsed.data.otp,
    });
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const userRow = await db.queryOne<{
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
      [challenge.uid]
    );

    if (!userRow) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    if (!Boolean(Number(userRow.is_active ?? 1))) {
      return NextResponse.json(
        { error: "This account has been deactivated by an administrator." },
        { status: 403 }
      );
    }

    if (!userRow.student_uid || !userRow.student_uid.trim()) {
      userRow.student_uid = await ensureUserStudentUid(db, userRow.id);
    }

    await db.execute("UPDATE users SET last_login_at = ? WHERE id = ?", [check.now, userRow.id]);
    await recordUserLogin(db, userRow.id, "password_otp", req, check.now);

    const user = mapUserRow({ ...userRow, last_login_at: check.now });
    const token = await createSessionToken(user.id, user.email, user.role);
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, setSessionCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Verify OTP error:", err);
    return NextResponse.json({ error: "OTP verification failed" }, { status: 500 });
  }
}
