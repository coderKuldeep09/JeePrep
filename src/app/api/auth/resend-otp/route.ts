import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { verifyOtpChallengeToken } from "@/lib/auth";
import { issueRegistrationOtp, issueStudentLoginOtp } from "@/lib/otp-email";

const ResendOtpSchema = z.object({
  challengeToken: z.string().min(10, "Verification session expired"),
});

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = ResendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const challenge = await verifyOtpChallengeToken(parsed.data.challengeToken);
    if (!challenge) {
      return NextResponse.json(
        { error: "Verification session expired. Please submit the form again." },
        { status: 401 }
      );
    }

    const db = await getDb();
    const purpose = challenge.purpose ?? "login";

    if (purpose === "register") {
      const prevSignup = await db.queryOne<{
        name: string;
        email: string;
        password_hash: string;
        target_exam: string;
        created_at: string;
      }>(
        "SELECT name, email, password_hash, target_exam, created_at FROM signup_otps WHERE id = ? AND email = ?",
        [challenge.otpId, challenge.email]
      );
      if (!prevSignup) {
        return NextResponse.json(
          { error: "Registration session not found. Please fill the form again." },
          { status: 404 }
        );
      }

      const elapsedSec = (Date.now() - new Date(prevSignup.created_at).getTime()) / 1000;
      if (elapsedSec < 20) {
        return NextResponse.json(
          { error: `Please wait ${Math.ceil(20 - elapsedSec)}s before resending OTP.` },
          { status: 429 }
        );
      }

      const existing = await db.queryOne<{ id: number }>(
        "SELECT id FROM users WHERE email = ?",
        [prevSignup.email]
      );
      if (existing) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in." },
          { status: 409 }
        );
      }

      const nextChallenge = await issueRegistrationOtp(db, {
        name: prevSignup.name,
        email: prevSignup.email,
        passwordHash: prevSignup.password_hash,
        targetExam: prevSignup.target_exam,
      });

      return NextResponse.json({
        requiresOtp: true,
        ...nextChallenge,
      });
    }

    const prevOtp = await db.queryOne<{ created_at: string }>(
      "SELECT created_at FROM login_otps WHERE id = ? AND user_id = ?",
      [challenge.otpId, challenge.uid]
    );
    if (prevOtp?.created_at) {
      const elapsedSec = (Date.now() - new Date(prevOtp.created_at).getTime()) / 1000;
      if (elapsedSec < 20) {
        return NextResponse.json(
          { error: `Please wait ${Math.ceil(20 - elapsedSec)}s before resending OTP.` },
          { status: 429 }
        );
      }
    }

    const user = await db.queryOne<{
      id: number;
      name: string;
      email: string;
      is_active: number | boolean;
    }>("SELECT id, name, email, is_active FROM users WHERE id = ?", [challenge.uid]);

    if (!user || !Boolean(Number(user.is_active ?? 1))) {
      return NextResponse.json({ error: "Account unavailable" }, { status: 403 });
    }

    const nextChallenge = await issueStudentLoginOtp(db, user);
    return NextResponse.json({
      requiresOtp: true,
      ...nextChallenge,
    });
  } catch (err) {
    console.error("Resend OTP error:", err);
    return NextResponse.json({ error: "Failed to resend OTP" }, { status: 500 });
  }
}
