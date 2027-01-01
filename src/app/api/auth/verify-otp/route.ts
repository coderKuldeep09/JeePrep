import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { recordUserLogin } from "@/lib/login-audit";
import { ensureUserStudentUid } from "@/lib/student-id";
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
        { error: "OTP session expired. Please sign in again to get a fresh code." },
        { status: 401 }
      );
    }

    const db = await getDb();
    const otpRow = await db.queryOne<{
      id: number;
      user_id: number;
      otp_hash: string;
      attempts: number;
      expires_at: string;
      consumed_at: string | null;
    }>(
      "SELECT id, user_id, otp_hash, attempts, expires_at, consumed_at FROM login_otps WHERE id = ? AND user_id = ?",
      [challenge.otpId, challenge.uid]
    );

    if (!otpRow || otpRow.consumed_at) {
      return NextResponse.json(
        { error: "This OTP has already been used or replaced. Request a new code." },
        { status: 401 }
      );
    }

    if (Date.now() > new Date(otpRow.expires_at).getTime()) {
      await db.execute("UPDATE login_otps SET consumed_at = ? WHERE id = ?", [
        new Date().toISOString(),
        otpRow.id,
      ]);
      return NextResponse.json(
        { error: "OTP has expired. Click Resend Code to get a new one." },
        { status: 401 }
      );
    }

    const attempts = Number(otpRow.attempts ?? 0);
    if (attempts >= 5) {
      return NextResponse.json(
        { error: "Too many wrong attempts. Please resend a new verification code." },
        { status: 429 }
      );
    }

    const secret = await resolveAuthSecret();
    const now = new Date().toISOString();

    if (!verifyOtpHash(parsed.data.otp, otpRow.otp_hash, secret)) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= 5) {
        await db.execute(
          "UPDATE login_otps SET attempts = ?, consumed_at = ? WHERE id = ?",
          [nextAttempts, now, otpRow.id]
        );
        return NextResponse.json(
          { error: "Maximum wrong attempts reached. Please click Resend Code for a new OTP." },
          { status: 429 }
        );
      }
      await db.execute("UPDATE login_otps SET attempts = ? WHERE id = ?", [nextAttempts, otpRow.id]);
      return NextResponse.json(
        { error: `Incorrect OTP. ${5 - nextAttempts} attempt(s) remaining.` },
        { status: 401 }
      );
    }

    await db.execute("UPDATE login_otps SET consumed_at = ? WHERE id = ?", [now, otpRow.id]);

    const userRow = await db.queryOne<{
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

    await db.execute("UPDATE users SET last_login_at = ? WHERE id = ?", [now, userRow.id]);
    await recordUserLogin(db, userRow.id, "password_otp", req, now);

    const user = mapUserRow({ ...userRow, last_login_at: now });
    const token = await createSessionToken(user.id, user.email, user.role);
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, setSessionCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Verify OTP error:", err);
    return NextResponse.json({ error: "OTP verification failed" }, { status: 500 });
  }
}
